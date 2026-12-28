/** What this device knows of the student's Notion between two syncs. No token and no text of a page: those stay out of it. */
import type { EntryRow, ModuleRow, PropName, SourceName, TaskRow } from "./model";

/** One of the three databases: its ids, and each property's id, which stays when the student renames it. */
export interface SourceRef {
  database: string;
  source: string;
  props: Partial<Record<PropName, string>>;
}

export interface Structure {
  page: { id: string; url: string };
  sources: Partial<Record<SourceName, SourceRef>>;
  /** The modules' relations and the views are there: nothing of the setup is left. */
  ready: boolean;
}

/**
 * A row as both sides last agreed on it. What differs from it in the app goes to Notion, what differs in Notion is the student's
 * edit there. `page` null: the student deleted the row in Notion, so it is never made again.
 */
export interface Known<Row> {
  page: string | null;
  row: Row;
}

export interface NotionState {
  structure: Structure | null;
  entries: Readonly<Record<string, Known<EntryRow>>>;
  tasks: Readonly<Record<string, Known<TaskRow>>>;
  modules: Readonly<Record<string, Known<ModuleRow>>>;
}

export const EMPTY_STATE: NotionState = { structure: null, entries: {}, tasks: {}, modules: {} };
