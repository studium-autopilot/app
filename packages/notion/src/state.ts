/** What this device knows of the student's Notion between two syncs. No token and no text of a page: those stay out of it. */
import type { IsoDate } from "@studium-autopilot/core";
import type { EntryRow, FileRow, PropName, SourceName, TaskRow } from "./model";

/** A part's database: its ids, and each property's id, which stays when the student renames it. */
export interface SourceRef {
  database: string;
  source: string;
  url: string;
  props: Partial<Record<PropName, string>>;
  /** Its views are there: nothing of the setup is left. */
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
export interface KnownFile extends Known<FileRow> {
  /** The version whose content is in Notion; null: only the link is. */
  sent: string | null;
  /** A version Notion refused, and when: it is handed over again another day, not at every sync. */
  refused?: { version: string; day: IsoDate };
}

export interface NotionState {
  sources: Partial<Record<SourceName, SourceRef>>;
  entries: Readonly<Record<string, Known<EntryRow>>>;
  tasks: Readonly<Record<string, Known<TaskRow>>>;
  files: Readonly<Record<string, KnownFile>>;
}

export const EMPTY_STATE: NotionState = { sources: {}, entries: {}, tasks: {}, files: {} };
