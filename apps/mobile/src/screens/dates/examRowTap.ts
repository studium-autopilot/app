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
