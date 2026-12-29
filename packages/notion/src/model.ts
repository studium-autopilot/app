/**
 * What the sync brings to Notion, in three parts the student picks one by one: ILIAS's documents (`FileRow`), lessons and dates
 * (`EntryRow`) and to-dos (`TaskRow`), as plain values. The app builds them and owns every word the student reads
 * (`NotionWords`). A module is a word in a column, the same in all three, so each part stands alone.
 */
import type { IsoDate } from "@studium-autopilot/core";

export type EntryKind =
  | "lecture"
  | "exercise"
  | "tutorial"
  | "seminar"
  | "course"
  | "exam"
  | "deadline"
  | "registration"
  | "event";
export const ENTRY_KINDS: readonly EntryKind[] = [
  "lecture",
  "exercise",
  "tutorial",
  "seminar",
  "course",
  "exam",
  "deadline",
  "registration",
  "event",
];

/** A day, or a span of days or hours, in Berlin's time. */
export interface When {
  date: IsoDate;
  endDate?: IsoDate;
  /** Minutes after midnight. */
  start?: number;
  end?: number;
}

export interface EntryRow {
  /** Stable for the same lesson or date, also when it moves. */
  id: string;
  title: string;
  when: When;
  kind: EntryKind;
  /** "B180 Jahresabschluss". */
  module?: string;
  place?: string;
  /** "Entfällt", "HS 9 statt HS 1": what the student must know at a glance. */
  hint?: string;
  link?: string;
  done: boolean;
  /** A tick in Notion counts in the app (deadlines, exams and events; a lesson has none). */
  tickable: boolean;
}

export interface TaskRow {
  id: string;
  title: string;
  due?: IsoDate;
  module?: string;
  done: boolean;
}

/** A file of ILIAS, with where it is in ILIAS's tree. */
export interface FileRow {
  id: string;
  title: string;
  module?: string;
  /** The folders below the module, "Vorlesung › Kapitel 1"; "" at its top. */
  folder: string;
  /** ILIAS's page of the folder. */
  link?: string;
  /** ILIAS's change date. */
  changed?: IsoDate;
  /** What the student must know of it ("Nicht mehr in ILIAS"). */
  hint?: string;
  /** Names the content ILIAS gave; null where there is nothing to upload (a recording, a file too large for the app). */
  version: string | null;
  /** With its extension. */
  name: string;
  size: number;
}

/** Everything the app wants in Notion now but the documents, which are read only when that part's turn comes. */
export interface StudyRows {
  today: IsoDate;
  entries: readonly EntryRow[];
  /** Every date was read since the student signed in: one that isn't in `entries` is gone, not still on its way. */
  complete: boolean;
  tasks: readonly TaskRow[];
  /** Every module the app has a word for. Another one on a to-do is the student's own and stays as it is. */
  modules: readonly string[];
}

/** The parts, in the order a sync takes them: the uploads take longest and hold up nothing. */
export type SourceName = "tasks" | "entries" | "files";
export const SOURCES: readonly SourceName[] = ["tasks", "entries", "files"];

/** The properties by what they mean; their names are the app's words, and the student may rename them in Notion. */
export const PROPS = {
  entries: ["title", "when", "kind", "module", "place", "hint", "done", "link", "key"],
  tasks: ["title", "done", "when", "module", "key"],
  files: ["title", "module", "folder", "file", "changed", "hint", "link", "key"],
} as const satisfies Record<SourceName, readonly string[]>;
export type PropName =
  | "title"
  | "when"
  | "kind"
  | "module"
  | "place"
  | "hint"
  | "done"
  | "link"
  | "key"
  | "folder"
  | "file"
  | "changed";

export interface NotionWords {
  sources: Record<SourceName, { title: string; icon: string }>;
  props: Record<SourceName, Partial<Record<PropName, string>>>;
  kinds: Record<EntryKind, { name: string; color: string }>;
  views: {
    month: string;
    week: string;
    upcoming: string;
    all: string;
    open: string;
    allTasks: string;
    byModule: string;
    newest: string;
  };
  /** The hint on a row with the student's notes whose lesson or date is no longer in the app. */
  removed: string;
  /**
   * The hint on a file that is only linked: over the workspace's limit, a kind that doesn't go there, one the app doesn't hold, or
   * one Notion refused all the same.
   */
  tooLarge: string;
  notTaken: string;
  notHere: string;
  refused: string;
  /**
   * What each column but the title says it is for. The app knows its columns by these whatever the student calls them, and its
   * database by the key's: within a database they differ, the three keys' differ too, and none ever changes.
   */
  notes: Record<SourceName, Partial<Record<PropName, string>>>;
  /** Follows the key's note until the database's views are made. */
  settingUp: string;
}
