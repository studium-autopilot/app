/**
 * The line that says nothing follows in a list beside another (`FitRows` › `endNote`, "Keine weiteren Fristen in den nächsten
 * 60 Tagen"): its longest form whose width at the text size drawn fits one line, or else its shortest, and only where the
 * note fits under the last row at its own height. Null where it doesn't fit. Measured against the "more" row it stands for and
 * at the default size, it stood cut at 1.35 times the size in the iPad's taller list beside a week with the exam card above it
 * (review U8-V3).
 */
export function endNoteForm({
  forms,
  last,
  room,
  rowHeight,
  noteHeight,
  widthOf,
  available,
}: {
  forms: readonly string[];
  /** The last row's lower edge from the list's top. */
  last: number;
  /** The list's height. */
  room: number;
  /** The "more" row's height: the note's until the note is measured. */
  rowHeight: number;
  /** The note's own height, once drawn. */
  noteHeight: number | null;
  /** A form's width at the size it is drawn at. */
  widthOf: (form: string) => number;
  /** The line's width. */
  available: number;
}): string | null {
  if (!forms.length || last + Math.max(rowHeight, noteHeight ?? 0) > room) return null;
  return forms.find((form) => widthOf(form) <= available) ?? forms[forms.length - 1] ?? null;
}
