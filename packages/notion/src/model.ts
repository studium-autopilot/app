/**
 * What the sync keeps the same in Notion: the student's lessons and dates (`EntryRow`), to-dos (`TaskRow`) and modules
 * (`ModuleRow`), as plain values. The app builds them and owns every word the student reads (`NotionWords`).
 */
import type { IsoDate, ModuleCode } from "@studium-autopilot/core";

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

export type ModuleWord = "open" | "planned" | "active" | "passed" | "failed";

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
  module?: ModuleCode;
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
  module?: ModuleCode;
  done: boolean;
}

export interface ModuleRow {
  code: ModuleCode;
  name: string;
  ects: number;
  semester?: string;
  status: string;
}

/** Everything the app wants in Notion now. */
export interface StudyRows {
  today: IsoDate;
  entries: readonly EntryRow[];
  tasks: readonly TaskRow[];
  modules: readonly ModuleRow[];
}

export type SourceName = "entries" | "tasks" | "modules";
export const SOURCES: readonly SourceName[] = ["entries", "tasks", "modules"];

/** The properties by what they mean; their names are the app's words, and the student may rename them in Notion. */
export const PROPS = {
  entries: ["title", "when", "kind", "module", "place", "hint", "done", "link", "key"],
  tasks: ["title", "done", "when", "module", "key"],
  modules: ["title", "code", "semester", "ects", "status", "key"],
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
  | "code"
  | "semester"
  | "ects"
  | "status";

export interface NotionWords {
  page: { title: string; icon: string; intro: string };
  sources: Record<SourceName, { title: string; icon: string }>;
  props: Record<SourceName, Partial<Record<PropName, string>>>;
  /** The property Notion adds on a module's page for what points to it. */
  backlinks: { entries: string; tasks: string };
  kinds: Record<EntryKind, { name: string; color: string }>;
  views: {
    month: string;
    week: string;
    upcoming: string;
    all: string;
    open: string;
    allTasks: string;
    modules: string;
  };
  /** The hint on a row with the student's notes whose lesson or date is no longer in the app. */
  removed: string;
  /** What the key's property says it is for. */
  keyNote: string;
}
