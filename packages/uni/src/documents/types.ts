/**
 * Row shapes of the document sync. Each maps 1:1 to a SQLite row (flat fields; arrays and the version object as JSON) and is keyed
 * by an ILIAS id, never by a path: paths are computed from the tree (`tree.ts`), so a rename in ILIAS changes one row.
 *
 * Two kinds of data are kept apart. Listing and file rows (`CourseRow`, `ContainerRow`, `DocumentRow`, `ItemRow`, `PageKeysRow`,
 * `SyncStateRow`, `GroupRow`) belong to this device and can be fetched again from ILIAS. `DocumentStateRow` is the
 * student's own state (seen, acknowledged version, new-version flag); the acknowledged version syncs between the student's
 * devices (the app's), the new-version flag stays on the device that found it.
 */
import type { IsoDate, ModuleCode } from "@studium-autopilot/core";
import type { PageBlock } from "../ilias/coursePage";

/** A course or group from "Meine Kurse und Gruppen" mirrored under its own top folder: the roots of the tree. */
export interface CourseRow {
  refId: string;
  type: "crs" | "grp";
  title: string;
  /** As the memberships page lists it. */
  description: string;
  /** Module code found in the title, only when the bundled catalog knows it. */
  moduleCode: ModuleCode | null;
  /** Position on the memberships page. */
  position: number;
  /** Folder under `Documents/`: `<Code> <catalog title>`, or the course title for a course without a module. */
  topFolder: string;
  /** The course's own folder inside a module folder it shares with other courses; "" when it is the module's only course. */
  subfolder: string;
  firstSeenAt: number;
  /** No longer on an `ok` memberships page. Its files stay. */
  removedAt: number | null;
  /** First time every container of the course had been listed `ok`; files found before that count as the first sync. */
  completeAt: number | null;
  /** "Veranstaltungszeitraum" from the memberships page; absent where ILIAS lists none. */
  period?: { start: IsoDate; end: IsoDate };
}

/**
 * ILIAS types the crawl descends into: course and group roots, folders, groups, sessions, content pages, media pools and their
 * folders (`mepfold`, not an ILIAS object type: a folder inside a pool).
 */
export type ContainerType = "crs" | "grp" | "fold" | "sess" | "copa" | "mep" | "mepfold";

export interface ContainerRow {
  /** ILIAS ref id. A course root has the course's ref id; a media pool folder is `mep:<pool ref>:<folder id>`. */
  id: string;
  courseId: string;
  /** Null for a course root. */
  parentId: string | null;
  type: ContainerType;
  /** ILIAS title; sessions use their stable dated title ("2026-10-12, 10:15 - 11:45: Vorlesung 1"). */
  title: string;
  /**
   * The description in full (`description.ts`): the parent's list text, or the container's own page's text when the list text is a
   * cut of it; "" for a course root (its course row has it).
   */
  description: string;
  /** The description the container's own page showed under its title in its last `ok` listing; "" before one or when none. */
  pageDescription: string;
  /** Folder name on disk, unique among its siblings. "" for a course root (named by its `CourseRow`). */
  name: string;
  /** Position in the parent's listing, so folders and files keep ILIAS order. */
  position: number;
  /** Object-group block the item is shown in on its parent page ("00 - Vorlesung"), "" if none. */
  blockTitle: string;
  /** Properties shown in the parent's listing (a session's material count); a change makes the container due at once. */
  hint: string;
  removedAt: number | null;
  /** Last `ok` listing. */
  listedAt: number | null;
  /** Last `ok` listing that found something new, removed, renamed or changed. */
  changedAt: number | null;
  /** Current revisit interval: 1 h after a change, doubling while unchanged, at most 7 days. */
  intervalMs: number;
  nextVisitAt: number;
  /** Failed listings in a row; they delay the next visit but never change what is known. */
  failures: number;
  /** Why the last listing failed; null after an `ok` one. `unknown` means ILIAS shows the page in a way the reader doesn't know. */
  problem: ListingProblem | null;
  /**
   * What the teacher wrote with the page editor above the items, passwords cut out; empty when nothing. A course root's is the
   * course page. A changed page is no sign of new material: it doesn't count as a change for the revisit schedule.
   */
  page: PageBlock[];
  /**
   * `LISTING_VERSION` of the last `ok` listing; 0 before one, and for rows from before 11/2026. A listing after one under a version
   * older than `CHANGES_COMPARABLE_SINCE` (a reader that read text differently) sets a new baseline for what the student sees as
   * changed (`textChanges.ts`) instead of reporting it.
   */
  listingVersion: number;
}

export type FileState = "remote" | "downloading" | "local";

export interface DocumentRow {
  /** ILIAS key: the ref id, `f<file id>` inside content pages, `mob:<file name>@<container>` for videos in page content. */
  id: string;
  courseId: string;
  parentId: string;
  /** "file", or "mob" for a video in page content (its URL carries a short-lived token). */
  type: "file" | "mob";
  title: string;
  /** Link from the last listing. */
  url: string;
  description: string;
  /** Properties as the listing shows them (type, size, date, "Version: 2", availability, "Neu"). */
  properties: string[];
  /** From the listing until the first download, then from the download. */
  extension: string | null;
  /** Bytes as ILIAS lists them (rounded), null when not shown. */
  size: number | null;
  modifiedDate: string | null;
  /** Listing values that change with a new upload (change date, size, version). */
  listing: string;
  position: number;
  blockTitle: string;
  /** File name on disk, unique among its siblings (case-insensitive, as APFS compares names). */
  name: string;
  firstSeenAt: number;
  removedAt: number | null;
  file: FileState;
  downloadStartedAt: number | null;
  /** SHA-256 and size of the local file; null while there is none. */
  sha256: string | null;
  bytes: number | null;
  /** Modification time of the local file right after the sync wrote it (`isSyncedFile`); null for files from before 11/2026. */
  fileModifiedAt: number | null;
  /** `listing` when the local file was downloaded; a different `listing` means ILIAS has a newer upload. */
  fileListing: string | null;
  /** Stays while the student has the file deleted: it says which download they deleted. */
  downloadedAt: number | null;
  /** The download stopped at the automatic limit: it waits for a tap. Cleared by a new upload. */
  oversize: boolean;
  /** Failed downloads in a row, and when the next automatic attempt may run. */
  failures: number;
  retryAt: number;
  /** The student deleted the file (Files app): no automatic download, also not of a new version, until a tap. */
  deletedAt: number | null;
  /** The ids this document had before (`successor.ts`); absent for one ILIAS always had under this id. */
  replaces?: readonly string[];
}

/** 1-based page numbers of the new version, inclusive. */
export interface PageRange {
  from: number;
  to: number;
}

export interface NewVersion {
  /** Pages of the new version whose text the acknowledged version didn't have; "unknown" without page texts for both. */
  changedPages: PageRange[] | "unknown";
  /** Pages of the acknowledged version without a counterpart in the new one. */
  removedPages: number;
  /** The version the student acknowledged (opened or marked seen). */
  previousSha: string;
  at: number;
}

/** The student's state of a document: synced between devices later, kept apart from the listing. */
export interface DocumentStateRow {
  id: string;
  seenAt: number | null;
  /** The version the student acknowledged; null when marked seen before any download. */
  seenSha: string | null;
  /** Shown until the student opens the file. */
  newVersion: NewVersion | null;
  updatedAt: number;
}

/** Normalised page-text hashes of one version of a document (`pageDiff.ts`), kept for the acknowledged and the current version. */
export interface PageKeysRow {
  documentId: string;
  sha256: string;
  pages: number[];
}

export interface SyncStateRow {
  /** ILIAS asked to slow down (429/503): no run before this time. */
  backoffUntil: number | null;
  /** Runs in a row that ended with `unavailable`; the backoff doubles with them. */
  unavailableRuns: number;
  /** A rename or move on disk whose row isn't written yet (`relocate.ts`); a run killed in between leaves it for the next. */
  moving: PendingMove | null;
  /** What a listing keeps grows now and then (`LISTING_VERSION`); a lower value lists every container again once. */
  listingVersion: number;
}

/**
 * The row to write once the disk has moved from `from` to the path the row gives. `temp`: the middle name of a case-only rename,
 * once chosen, so the second hop can be finished. A `root` is a course's place (`layout.ts`).
 */
export type PendingMove = (
  | { kind: "container"; row: ContainerRow; from: string }
  | { kind: "document"; row: DocumentRow; from: string }
  | { kind: "root"; row: CourseRow; from: string }
) & { temp?: string };

export type ListingProblem = "unknown" | "no-access" | "not-found" | "blocked-host";

export type DownloadProblem =
  | "no-access"
  | "not-found"
  /** ILIAS answered with a page instead of the file. */
  | "not-a-file"
  | "not-downloadable"
  /** Fewer bytes on disk than the transport reported. */
  | "incomplete"
  | "network"
  /** Larger than even a tap may download. */
  | "too-large"
  | "file-system";

/** What the student sees per document; `newVersion` and `removedAt` are flags on top. */
export type DocumentStatus = "remote" | "downloading" | "new" | "seen";

/**
 * An object a listing shows that is neither a folder nor a file: forum, test, link, video, exercise, a media pool's video or
 * snippet (it opens ILIAS's preview; nothing of a pool is downloaded), a group one can't open, any type ILIAS adds later. The
 * app shows it with "In ILIAS öffnen", so nothing on ILIAS goes missing. Gone like files: only an `ok` listing without it sets
 * `removedAt`.
 */
export interface ItemRow {
  /** The listing's key (`ContainerItem.id`): usually the ref id; `mep:<pool ref>:<item id>` inside a media pool. */
  id: string;
  courseId: string;
  parentId: string;
  /** ILIAS short type ("frm", "tst", "webr", "xvid", "exc", "grp", a pool's "mob" and "pg", …), "" when the listing didn't say. */
  type: string;
  title: string;
  description: string;
  /** As ILIAS writes them ("Beiträge (Ungelesen): 4 (1)", "Freie Plätze: 5"). */
  properties: string[];
  /** Link from the listing; null when ILIAS lists it without one (then the app opens its folder). */
  url: string | null;
  position: number;
  blockTitle: string;
  removedAt: number | null;
}

/**
 * Something on ILIAS the student hasn't marked seen, besides files (they have "neu" and "neue Fassung"): an edited page text or
 * description, or an object new in a folder already known (`textChanges.ts`). Kept until marked seen.
 */
export interface ChangeRow {
  /** `<kind>:<object id>`: one open change per object and kind. */
  id: string;
  kind: ChangeKind;
  /** The container (its page, or itself when new), document or item. */
  objectId: string;
  courseId: string;
  /** What the student last saw: the page's blocks or the description; null for a new object. */
  before: PageBlock[] | string | null;
  /** When the latest change was found. */
  at: number;
}

export type ChangeKind = "new" | "page" | "description";

/** A group from "Meine Kurse und Gruppen", as listed there; all rows are replaced by every `ok` memberships page. */
export interface GroupRow {
  refId: string;
  title: string;
  /** Often holds the time and room ("Dienstag, 16:15 - 17:45 Uhr, Raum 0.12"), with its line breaks. */
  description: string;
  /** The heading it is listed under: usually its course or folder, sometimes a semester. */
  heading: string;
  /** "Veranstaltungszeitraum" from the memberships page; absent where ILIAS lists none. */
  period?: { start: IsoDate; end: IsoDate };
}
