/** What a tap on an exam row does (`ExamRow`). */
export type ExamRowTap = "close" | "grade" | "toggle" | "link";

/**
 * An open row closes first, even once "Note eintragen" applies: ticking "Abhaken" in it turns a registered exam into one written
 * without a result, and the panel has to stay to take the tick back. A closed row written without a result goes to the module's
 * status for the grade; on Prüfungen any other row opens in place, elsewhere (Heute) it is a link to the exam.
 */
export function examRowTap(row: { gradeDue: boolean; onPage: boolean; open: boolean }): ExamRowTap {
  if (row.open) return "close";
  if (row.gradeDue) return "grade";
  return row.onPage ? "toggle" : "link";
}

/**
 * What an exam row shows and does: its details while open on Prüfungen, whether "Note eintragen" applies or not (`examRowTap`),
 * and the disclosure while a tap would open or close it rather than lead to the grade.
 */
export function examRowView(row: { gradeDue: boolean; onPage: boolean; open: boolean }): {
  details: boolean;
  disclosure: boolean;
  tap: ExamRowTap;
} {
  const open = row.onPage && row.open;
  return { details: open, disclosure: row.onPage && (open || !row.gradeDue), tap: examRowTap({ ...row, open }) };
}

/** The open rows with `id` open: a link that names it, a pin or checklist row of the page. */
export function withOpen(open: ReadonlySet<string>, id: string): ReadonlySet<string> {
  return open.has(id) ? open : new Set(open).add(id);
}

/** The open rows after a tap on `id`'s own row: only that row changes. */
export function toggled(open: ReadonlySet<string>, id: string): ReadonlySet<string> {
  const next = new Set(open);
  if (!next.delete(id)) next.add(id);
  return next;
}

/** The exam row Prüfungen brings into sight; `until` is set once the page scrolled to it for the first time. */
export interface RowTarget {
  id: string;
  until: number | null;
}

/** How long after that scroll the page still follows the row: the timeline above measures itself late and pushes the row down. */
const SETTLES_MS = 1_000;

/** The target to scroll to now that row `id` (or the page above it) was laid out, or null when the page stays where it is. */
export function followRow(target: RowTarget | null, id: string, now: number): RowTarget | null {
  if (target?.id !== id) return null;
  const until = target.until ?? now + SETTLES_MS;
  return now <= until ? { id, until } : null;
}
