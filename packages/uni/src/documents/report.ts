/**
 * What a run did, as counts and enums for notifications and the Unterlagen header; the app writes the sentences. Folders are
 * named by key and module code only, since a course title can carry a join password and never goes on the lock screen.
 */
import type { ModuleCode } from "@studium-autopilot/core";
import type { NoAnswer } from "../errors";
import type { LoginAttempt } from "../login/attempt";
import type { DocumentTree } from "./tree";
import type { CourseRow, DownloadProblem, ListingProblem, NewVersion, PageRange } from "./types";

/** `module:<code>` for a module folder, `course:<ref id>` for the folder of a course without a module. */
export function folderKeyOf(course: Pick<CourseRow, "moduleCode" | "refId">): string {
  return course.moduleCode ? `module:${course.moduleCode}` : `course:${course.refId}`;
}

export interface FolderReport {
  key: string;
  moduleCode: ModuleCode | null;
  /** Documents that appeared in ILIAS since the course was first crawled completely: worth a notification. */
  newDocuments: number;
  /** Documents found while the course was still being crawled for the first time: no notification. */
  firstSyncDocuments: number;
  newVersions: number;
  removed: number;
}

export type SyncStop =
  /** The time budget ran out; the next run continues where this one stopped. */
  | { reason: "budget" }
  /** ILIAS asked to slow down earlier; nothing was requested. */
  | { reason: "backoff"; until: number }
  /** ILIAS answered 429 or 5xx: no run before `until`. */
  | { reason: "unavailable"; status: number; until: number }
  /** The login was refused, failed or ILIAS kept showing its login page (`attempt` null). */
  | { reason: "login"; attempt: LoginAttempt | null }
  /** No answer: the device is offline, or outside the university network without eduVPN (`vpn-required`). */
  | { reason: NoAnswer }
  | { reason: "aborted" };

export interface SyncReport {
  startedAt: number;
  finishedAt: number;
  /** Null when everything due was done. */
  stop: SyncStop | null;
  /** Only folders with something to report. */
  folders: FolderReport[];
  newVersions: { documentId: string; folderKey: string; changedPages: PageRange[] | "unknown" }[];
  removedCourses: number;
  problems: { listings: Partial<Record<ListingProblem, number>>; downloads: Partial<Record<DownloadProblem, number>> };
  /** Local files gone from disk: the student deleted them in the Files app. */
  deletedByStudent: number;
  /** Listed objects of a type the app doesn't know (`isKnownItemType`), by type ("" when the listing didn't say). */
  unknownTypes: Record<string, number>;
  /**
   * Pages this run read (the memberships page and container listings ILIAS served as pages the readers know) and files it
   * downloaded. A failed one (login, 503, no answer, an unknown page) isn't counted, so both 0 means nothing came from ILIAS.
   */
  listed: number;
  downloaded: number;
  /** Listings that said something the app didn't know: without one, and without a download, the screens show the same. */
  changed: number;
  /** Work left for a later run. */
  pending: { containers: number; downloads: number };
}

export function emptyReport(startedAt: number): SyncReport {
  return {
    startedAt,
    finishedAt: startedAt,
    stop: null,
    folders: [],
    newVersions: [],
    removedCourses: 0,
    problems: { listings: {}, downloads: {} },
    deletedByStudent: 0,
    unknownTypes: {},
    listed: 0,
    downloaded: 0,
    changed: 0,
    pending: { containers: 0, downloads: 0 },
  };
}

function folderOf(report: SyncReport, tree: DocumentTree, courseId: string): FolderReport | null {
  const course = tree.courses.get(courseId);
  if (!course) return null;
  const key = folderKeyOf(course);
  let folder = report.folders.find((entry) => entry.key === key);
  if (!folder) {
    folder = { key, moduleCode: course.moduleCode, newDocuments: 0, firstSyncDocuments: 0, newVersions: 0, removed: 0 };
    report.folders.push(folder);
  }
  return folder;
}

export function countAdded(
  report: SyncReport,
  tree: DocumentTree,
  courseId: string,
  count: number,
  firstSync: boolean,
): void {
  const folder = count > 0 ? folderOf(report, tree, courseId) : null;
  if (!folder) return;
  if (firstSync) folder.firstSyncDocuments += count;
  else folder.newDocuments += count;
}

export function countRemoved(report: SyncReport, tree: DocumentTree, courseId: string, count: number): void {
  const folder = count > 0 ? folderOf(report, tree, courseId) : null;
  if (folder) folder.removed += count;
}

export function countNewVersion(report: SyncReport, tree: DocumentTree, documentId: string, version: NewVersion): void {
  const document = tree.documents.get(documentId);
  const folder = document ? folderOf(report, tree, document.courseId) : null;
  if (!folder) return;
  folder.newVersions++;
  report.newVersions.push({ documentId, folderKey: folder.key, changedPages: version.changedPages });
}

export function countProblem<K extends string>(counts: Partial<Record<K, number>>, kind: K): void {
  counts[kind] = (counts[kind] ?? 0) + 1;
}

export function countUnknownType(report: SyncReport, type: string): void {
  report.unknownTypes[type] = (report.unknownTypes[type] ?? 0) + 1;
}
