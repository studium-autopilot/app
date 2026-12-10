/**
 * The shapes `documentsView` returns (`queries.ts`): what the app shows of the document sync: a module's page, folders, the new files.
 */
import type { ModuleCode } from "@studium-autopilot/core";
import type { PageBlock } from "../ilias/coursePage";
import type { SessionTitle } from "../ilias/values";
import type { ItemFacts } from "./itemFacts";
import type { ChangeMark } from "./textChanges";
import type { DocumentStatus, NewVersion } from "./types";
import type { DatedRow } from "./weekPlan";

export interface DocumentView {
  kind: "document";
  id: string;
  title: string;
  name: string;
  moduleCode: ModuleCode | null;
  /** Where the file is, or will be once downloaded. */
  path: string | null;
  status: DocumentStatus;
  newVersion: NewVersion | null;
  /** Gone from ILIAS (itself or a folder above); the file stays. */
  removed: boolean;
  extension: string | null;
  /** Bytes of the local file, else as listed. */
  size: number | null;
  modifiedDate: string | null;
  blockTitle: string;
  description: string;
  /** As the listing shows them ("pdf", size, date, "Version: 2", availability). */
  properties: readonly string[];
  downloadedAt: number | null;
  /** ILIAS's page of the folder the file is in, for "In ILIAS öffnen". */
  iliasUrl: string | null;
  /** An edited description the student hasn't seen (a file's own news is `status` and `newVersion`). */
  change: ChangeMark | null;
}

export interface Tally {
  documents: number;
  newDocuments: number;
  newVersions: number;
  /** Objects other than files and folders that are new to the student (a test, a link, a forum). */
  newItems: number;
  /** Edited pages (the folder's own included) and descriptions the student hasn't seen. */
  textChanges: number;
}

export interface FolderView extends Tally {
  kind: "folder";
  id: string;
  title: string;
  name: string;
  removed: boolean;
  /** ILIAS's page of this folder, session, group or course. */
  iliasUrl: string | null;
  /** A session's date, times and topic, read from its title; null for other folders and a session title without a date. */
  session: Omit<SessionTitle, "stableTitle"> | null;
  description: string;
  /**
   * Read and nothing in it: no file, item, page text or subfolder with any. ILIAS shows it as well ("Tutoriumsblatt III", a
   * session without material); the app shows it greyed out. False while it or a folder below it is `pending`.
   */
  empty: boolean;
  /**
   * The last listing found a page the reader doesn't know, or ILIAS refused the folder before it was ever read: it may hold more
   * than shown, ILIAS has it all.
   */
  unreadable: boolean;
  /** It, or a folder below it, waits for its first listing: it may hold more than shown, a coming refresh reads it. */
  pending: boolean;
  /** New to the student, or its description edited. */
  change: ChangeMark | null;
}

/** An object the app doesn't open itself: forum, test, link, video, exercise, a group one can't enter, any type ILIAS adds. */
export interface ItemView {
  kind: "item";
  id: string;
  /** ILIAS short type ("frm", "tst", "webr", …, "" unknown); the app names it, with a general word for the rest. */
  type: string;
  title: string;
  description: string;
  /** As ILIAS writes them ("Beiträge (Ungelesen): 4 (1)", "Freie Plätze: 5"). */
  properties: readonly string[];
  /** For "In ILIAS öffnen": the item's own page, else (listed without a link) the page of its folder. */
  iliasUrl: string | null;
  /** True when `iliasUrl` is the item's own page. */
  ownLink: boolean;
  blockTitle: string;
  /** New to the student, or its description edited; never its properties (an unread count). */
  change: ChangeMark | null;
  /** Unread posts, last day to join, free places, as its properties say. */
  facts: ItemFacts;
}

export type FolderEntry = FolderView | DocumentView | ItemView;

export interface ModuleFolderView extends Tally {
  key: string;
  moduleCode: ModuleCode | null;
  name: string;
  /** The course's ILIAS page when the folder holds one course; null with several (each subfolder has its own). */
  iliasUrl: string | null;
  /** A folder of its courses waits for its first listing (`FolderView.pending`). */
  pending: boolean;
}

export interface CoursePageView {
  /** The top folder the course is in, as in `modules`. */
  key: string;
  moduleCode: ModuleCode | null;
  refId: string;
  /** The course's folder inside its module folder; "" when it is the module's only course. */
  name: string;
  iliasUrl: string | null;
  blocks: readonly PageBlock[];
  /** The table rows that name a day or range (`weekPlan.ts`), dated as of the page's last listing. */
  datedRows: DatedRow[];
  /** The page was edited since the student last saw it. */
  change: ChangeMark | null;
}

/** A change for the list of what is new in a module, with where it is. */
export interface ChangeView extends ChangeMark {
  /** The top folder it is in (`modules[].key`). */
  top: string;
  /**
   * The node to open to see it: the folder holding a new object or an edited description, the folder whose page was edited, the
   * top folder for a course page.
   */
  node: string;
  /** The object as its folder lists it (for a page, the folder); null for a course page. */
  entry: FolderEntry | null;
  /** The course it belongs to. */
  courseId: string;
}

export interface DocumentsView {
  /** Top folders: modules by code, then the folders of courses without a module. */
  modules: ModuleFolderView[];
  /** Rows of every shown folder in ILIAS order, by node: `module:<code>`, `course:<ref id>` or a container id. */
  folders: ReadonlyMap<string, readonly FolderEntry[]>;
  /** What the teacher wrote above the items, for every shown folder with text, by container id; course roots are in `coursePages`. */
  pages: ReadonlyMap<string, readonly PageBlock[]>;
  /** New and new-version files across all modules, newest first. */
  newDocuments: DocumentView[];
  /** Course pages with text, of current courses in memberships order. */
  coursePages: CoursePageView[];
  /** Edited pages of shown folders below the course roots (course pages carry theirs), by container id. */
  pageChanges: ReadonlyMap<string, ChangeMark>;
  /** Everything the student hasn't seen besides files, newest first. */
  changes: ChangeView[];
}
