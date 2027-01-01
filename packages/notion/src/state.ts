/** What this device knows of the student's Notion between two syncs. No token and no text of a page: those stay out of it. */
import type { EntryRow, FileRow, PropName, SourceName, TaskRow } from "./model";

/** A part's database: its ids, and each property's id, which stays when the student renames it. */
export interface SourceRef {
  database: string;
  source: string;
  url: string;
  props: Partial<Record<PropName, string>>;
  /** Its views are there: nothing of the setup is left. One found again counts as finished. */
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
/** A to-do's `page` is absent while nothing is known of it: after the link ended (`afterLink`). */
export interface KnownTask {
  page?: string | null;
  row: TaskRow;
}
export interface KnownFile extends Known<FileRow> {
  /** The version whose content is in Notion; null: only the link is. */
  sent: string | null;
  /** The version Notion refused: only another one is handed over. */
  refused?: string;
}

export interface NotionState {
  sources: Partial<Record<SourceName, SourceRef>>;
  entries: Readonly<Record<string, Known<EntryRow>>>;
  tasks: Readonly<Record<string, KnownTask>>;
  files: Readonly<Record<string, KnownFile>>;
}

export const EMPTY_STATE: NotionState = { sources: {}, entries: {}, tasks: {}, files: {} };

/**
 * What stays once the link ended: each to-do as both sides last agreed on it, so what the student changes in the app until they
 * connect again counts as newer. Without the pages: one that is gone from Notion by then deletes nothing in the app.
 */
export const afterLink = ({ tasks }: NotionState): NotionState => ({
  ...EMPTY_STATE,
  tasks: Object.fromEntries(Object.entries(tasks).map(([id, { row }]) => [id, { row }])),
});
