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
 * edit there. `page` null: the student deleted the row in Notion, so it is never made again. Absent: the link ended since
 * (`afterLink`), and the next sync looks for it.
 */
export interface Known<Row> {
  page?: string | null;
  row: Row;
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
  tasks: Readonly<Record<string, Known<TaskRow>>>;
  files: Readonly<Record<string, KnownFile>>;
}

export const EMPTY_STATE: NotionState = { sources: {}, entries: {}, tasks: {}, files: {} };

/**
 * What stays once the link ended: each row as both sides last agreed on it, so what changes in the app until the student connects
 * again counts as newer, and what they deleted in Notion stays deleted. Without the pages: one that is gone by then deletes
 * nothing in the app. A to-do deleted there is still to be deleted here, and is kept instead.
 */
export function afterLink({ entries, tasks, files }: NotionState): NotionState {
  const unlinked = <Row extends Known<unknown>>(rows: Readonly<Record<string, Row>>, deleted: boolean) =>
    Object.fromEntries(
      Object.entries(rows).map(([id, { page, ...row }]) => [id, deleted && page === null ? { ...row, page } : row]),
    ) as Record<string, Row>;
  return { sources: {}, entries: unlinked(entries, true), tasks: unlinked(tasks, false), files: unlinked(files, true) };
}
