/**
 * The documents part of the store contract (`store.ts`): ILIAS's folders, files and other items as the screens see them, what
 * changed on ILIAS, the search, the student's own files in a module's folder, and how a download or opening a file ended.
 */
import type { IsoDate, ModuleCode } from "@studium-autopilot/core";
import type { ChangeKind, ItemFacts, PageBlock, Snippet, UnitChange } from "@studium-autopilot/uni";
import type { RefreshProblem } from "./connections";

export interface FolderRow {
  id: string;
  title: string;
  moduleCode: ModuleCode | null;
  fileCount: number;
  newCount: number;
  newVersionCount: number;
  /** Below it: objects other than files new to the student (a test, a link), and edited page texts and descriptions. */
  newItemCount: number;
  textChangeCount: number;
  /** The folder itself is new to the student, or its description was edited. */
  change: ChangeInfo | null;
  /** The folder's page in ILIAS ("In ILIAS öffnen"); null for a module folder with several courses. */
  iliasUrl: string | null;
  /**
   * A session folder, read from its ILIAS title "2026-10-12, 10:15 - 11:45: Sitzung 1: Vektoren und Matrizen", so the row can say
   * "Sitzung 1 · Vektoren und Matrizen" over "Mo 12.10. · 10:15–11:45". `topic` is what the teacher wrote after the times, maybe
   * "". Null for other folders. The Files app keeps the ILIAS name.
   */
  session: SessionInfo | null;
  /** What ILIAS shows under the title, "" when nothing. */
  description: string;
  /** Read and nothing in it (ILIAS shows it as well): greyed out and compact (Philip, 09.11.). */
  empty: boolean;
  /** ILIAS showed its page in a way the app doesn't know: it may hold more than shown; "In ILIAS öffnen" has it all. */
  unreadable: boolean;
  /** It, or a folder below it, hasn't been read yet: it may hold more than shown, and a coming refresh reads it. */
  pending: boolean;
}

export interface SessionInfo {
  date: IsoDate;
  /** Minutes after midnight; null when the title has no times. */
  startMinute: number | null;
  endMinute: number | null;
  /** Only for a session over several days. */
  endDate: IsoDate | null;
  topic: string;
}

export type FileState = "remote" | "downloading" | "new" | "seen";

export interface FileRow {
  id: string;
  /** ILIAS title as shown in lists. */
  title: string;
  /** Name on disk, `<Code> <ILIAS title>.<ext>`. */
  fileName: string;
  extension: string;
  sizeBytes: number | null;
  modifiedOn: IsoDate | null;
  state: FileState;
  /** Set until the student opens the new version; page ranges, e.g. [[5, 7], [12, 12]]. Empty when pages are unknown. */
  newVersion: { changedPages: readonly (readonly [number, number])[] } | null;
  removedInIlias: boolean;
  /** file:// URI once downloaded (QuickLook, share sheet). */
  uri: string | null;
  moduleCode: ModuleCode | null;
  /** ILIAS's page of the folder the file is in ("In ILIAS öffnen"). */
  iliasUrl: string | null;
  /** What ILIAS shows under the title, "" when nothing. */
  description: string;
  /** As ILIAS lists them ("pdf", size, date, "Version: 2", availability). */
  properties: readonly string[];
  /** An edited description the student hasn't seen. */
  change: ChangeInfo | null;
  /** The module or course folder it is in (`modules[].id`). */
  topFolderId: string;
}

/**
 * Something ILIAS lists that the app doesn't open itself: forum, test, link, video, exercise, a group one can't enter, any type
 * ILIAS adds. Shown as a row with "In ILIAS öffnen", so nothing on the page goes missing.
 */
export interface ItemEntry {
  id: string;
  /** ILIAS short type ("frm", "tst", "webr", "xvid", "exc", "grp", "mep", "lti", …, "" unknown): the row names it, "Eintrag" for the rest. */
  type: string;
  title: string;
  description: string;
  /** As ILIAS writes them ("Beiträge (Ungelesen): 4 (1)", "Freie Plätze: 5"). */
  properties: readonly string[];
  /** The item's own page, else (ILIAS lists it without a link) its folder's page. */
  iliasUrl: string | null;
  ownLink: boolean;
  /** Object-group block it is shown in ("00 - Vorlesung"), "" if none. */
  blockTitle: string;
  /** New to the student, or its description edited (never its properties, such as an unread count). */
  change: ChangeInfo | null;
  /** Unread posts, last day to join, free places, read from its properties for a folded row. */
  facts: ItemFacts;
}

/**
 * Something on ILIAS the student hasn't seen besides files (a file's news is its `state` and `newVersion`): a new object, or an
 * edited page text or description, kept until marked seen (`markChangesSeen`).
 */
export interface ChangeInfo {
  id: string;
  kind: ChangeKind;
  /** When it was found (ms). */
  at: number;
  /** What differs, unit by unit (a description is one paragraph); [] for something new. */
  units: readonly UnitChange[];
}

/** A change in a module's list "Neu und geändert". */
export interface ChangeEntry extends ChangeInfo {
  /** The module folder (`modules[].id`). */
  moduleId: string;
  /** The folder to open to see it (`folder(id)`): where the object is listed, the folder whose page changed, the module for a course page. */
  folderId: string;
  /** The object as its folder lists it (for a page change the folder); null for a course page. */
  entry: { kind: "folder"; row: FolderRow } | { kind: "file"; row: FileRow } | { kind: "item"; row: ItemEntry } | null;
}

export interface FolderContents {
  folder: FolderRow;
  /** From the module folder down to the parent, for the back title only (no breadcrumbs on screen). */
  ancestors: readonly FolderRow[];
  /** In ILIAS order. */
  folders: readonly FolderRow[];
  files: readonly FileRow[];
  items: readonly ItemEntry[];
  /** Folders, files and items together in ILIAS order, for a screen that mixes them as ILIAS does. */
  order: readonly { kind: "folder" | "file" | "item"; id: string }[];
  /** What the teacher wrote above the items (content pages, folders); a course's own page is in `coursePages`. */
  page: readonly PageBlock[];
  /** The page was edited since the student last saw it. */
  pageChange: ChangeInfo | null;
}

export interface CoursePage {
  /** The top folder the course is in (`modules[].id`). */
  folderId: string;
  moduleCode: ModuleCode | null;
  /** The course's folder when its module has several courses, else "". */
  courseName: string;
  /** "In ILIAS öffnen". */
  iliasUrl: string | null;
  /** Paragraphs, lists, tables and boxes in page order; a `null` line is where a course password was cut out. */
  blocks: readonly PageBlock[];
  /**
   * "Diese Woche": the table rows whose day or range touches this week. `table` counts the tables of `blocks` in
   * reading order, boxes included, from 0; `row` indexes that table's `rows` (the head is row 0); `cell` is the one with the
   * day or range `from`–`to`.
   */
  thisWeek: readonly { table: number; row: number; cell: number; from: IsoDate; to: IsoDate }[];
  /** The page was edited since the student last saw it. */
  change: ChangeInfo | null;
}

export interface DocumentsSnapshot {
  /** Top folders: one per module, then courses without a module. */
  modules: readonly FolderRow[];
  /** New and new-version files across all modules, newest first. */
  newFiles: readonly FileRow[];
  /** What teachers wrote above the items of their course (week plan, room changes), in memberships order. */
  coursePages: readonly CoursePage[];
  /** Everything the student hasn't seen on ILIAS besides files, newest first. */
  changes: readonly ChangeEntry[];
  folder(id: string): FolderContents | null;
  /** Any shown file by id (a search hit, a link from another screen). */
  file(id: string): FileRow | null;
}

/** "Suche in Unterlagen": page text of downloaded PDFs and the titles of all files (packages/uni/src/documents/search.ts). */
export type DocumentSearch =
  /** No word of at least 3 letters yet. */
  | { kind: "too-short" }
  | {
      kind: "ok";
      /**
       * A match in the title first, then by the best page; the best 50. `pages` holds a file's best five pages, `pageCount` all
       * pages found ("S. 3, 7, 9, 12, 15 und 4 weitere").
       */
      hits: readonly {
        file: FileRow;
        titleMatch: boolean;
        pages: readonly { page: number; snippet: Snippet }[];
        pageCount: number;
      }[];
      /** Files found beyond `hits` ("Die 50 besten von 73 Treffern"). */
      more: number;
      /** False when the search stopped at its limit of 300 pages: the counts are lower bounds, a narrower search finds the rest. */
      complete: boolean;
      /** A word that occurs nowhere, and the word searched for instead ("Meintest du …"). */
      corrected: readonly { term: string; word: string }[];
      /** Downloaded PDFs whose text is still being read; their pages aren't found yet. */
      unindexed: number;
    };

/**
 * How a tap download ended, for a toast. A `RefreshProblem` (offline, login, ILIAS busy, storage) also shows in the refresh line;
 * the rest concern only this file.
 */
export type DownloadOutcome =
  | "done"
  /** A refresh or another tap is downloading it already, or the files are moving between the device and iCloud Drive. */
  | "busy"
  /** Deleted in ILIAS, or a video no longer on its page. */
  | "gone"
  | "no-access"
  /** Over 2 GB, more than even a tap downloads. */
  | "too-large"
  /** ILIAS answered with a page instead of the file. */
  | "not-a-file"
  /** Broke off or couldn't be read; trying again may work. */
  | "failed"
  /** No uni login on this device, as after a restore to a new device that brought the rows but not the Keychain. */
  | "no-login"
  | RefreshProblem;

/** A file in a module's folder that didn't come from ILIAS: added on the module page or in the Files app (`ownFiles`). */
export interface OwnFileRow {
  /** Relative to the app container, `Documents/<module folder>/…`; for `prepareOwnFile`. */
  path: string;
  /** Its name on disk. */
  name: string;
  /** The folders between the module's folder and the file ("Altklausuren"), "" directly in it. */
  folder: string;
  /** The same folders by ILIAS's title where the sync made them for ILIAS's, else by their names on disk; [] directly in it. */
  folderTitles: readonly string[];
  /** file:// URI (QuickLook, share sheet). */
  uri: string;
}

/** A file the document picker copied for "Datei hinzufügen": its copy and the name it had. */
export interface PickedUpload {
  uri: string;
  name: string;
}

/**
 * How "Datei hinzufügen" ended: `busy` while the files move between the device and iCloud Drive; else the names the files got
 * (`renamed` when a taken name was numbered or the disk couldn't take a character) and how many failed.
 */
export type AddedFiles =
  | { kind: "busy" }
  | { kind: "done"; added: readonly { name: string; renamed: boolean }[]; failed: number };

/**
 * A file made ready for QuickLook or the share sheet (`prepareFile`): "pending" while iCloud is still downloading it (or the
 * files are moving), "missing" when it isn't there any more (deleted in the Files app), "failed" when iCloud reported an error.
 */
export type PreparedFile = "ready" | "pending" | "missing" | "failed";

export interface DocumentActions {
  downloadDocument(id: string): Promise<DownloadOutcome>;
  /** The student opened these folders (`FolderRow.id`): what they show is read again, quietly, unless that was just now. */
  visitFolders(folders: readonly string[]): Promise<void>;
  markDocumentsSeen(ids: readonly string[]): Promise<void>;
  /** The student saw these changes (`ChangeInfo.id`): expanded the edit or opened the new thing. */
  markChangesSeen(ids: readonly string[]): Promise<void>;
  searchDocuments(query: string): Promise<DocumentSearch>;
  /** Downloads an iCloud-evicted file before opening or sharing (`FileRow.uri`). */
  prepareFile(id: string): Promise<PreparedFile>;
  /** The module page's "Eigene Dateien": what is in the module's folder that didn't come from ILIAS. */
  ownFiles(code: ModuleCode): Promise<OwnFileRow[]>;
  /** "Datei hinzufügen": copies picked files into the module's folder without replacing existing names. */
  addOwnFiles(code: ModuleCode, files: readonly PickedUpload[]): Promise<AddedFiles>;
  /** `prepareFile` for an own file. */
  prepareOwnFile(path: string): Promise<PreparedFile>;
}
