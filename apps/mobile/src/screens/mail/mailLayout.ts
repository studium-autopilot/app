import { TYPE } from "../../ui/tokens";

/** About 85 characters of body text per line (design.md: running text wraps at ~90). */
const MEASURE_EM = 40;
/** The narrowest the column beside the text may be: an address on three lines, an attachment's name on two. */
const SIDE_MIN = 260;

/**
 * The width of a mail's text column where the page has room for a column beside it (the head lines and the attachments): an
 * iPad's full width would set the text in lines of about 120 characters. Null where it hasn't: the text then takes the page's
 * width, as on a phone. The measure grows with the text size, so at large sizes the page goes back to one column.
 */
export function mailTextColumn(contentWidth: number, gap: number, fontScale: number): number | null {
  const measure = Math.round(MEASURE_EM * TYPE.body * Math.min(fontScale, 2));
  return contentWidth - measure - gap >= SIDE_MIN ? measure : null;
}
