import { TYPE } from "../../ui/tokens";

/** About 85 characters of body text per line (running text wraps at ~90). */
const MEASURE_EM = 40;
/** The narrowest the column beside the text may be: an address on three lines, an attachment's name on two. */
const SIDE_MIN = 260;

/** The longest line a mail's text takes; it grows with the text size. */
export const mailMeasure = (fontScale: number): number => Math.round(MEASURE_EM * TYPE.body * Math.min(fontScale, 2));

/**
 * The width of a mail's text column where the page has room for a column beside it (the head lines and the attachments): a wide
 * window's full width would set the text in lines of about 120 characters. Null where it hasn't: the text then takes the page's
 * width, as on a phone. The measure grows with the text size, so at large sizes the page goes back to one column.
 */
export function mailTextColumn(contentWidth: number, gap: number, fontScale: number): number | null {
  const measure = mailMeasure(fontScale);
  return contentWidth - measure - gap >= SIDE_MIN ? measure : null;
}

/** The narrowest panes at the default text size: an 11" iPad in portrait beside the app's sidebar. */
const LIST_MIN = 300;
const MAIL_MIN = 440;
const LIST_MAX = 400;
const LIST_SHARE = 0.321;
/** Below this a screen's short side is a phone's, also turned: it keeps one column. */
const TABLET_SIDE = 600;

/** Whether the device can show two panes at all: an iPad (any tablet) or a window of the Windows app, never a phone. */
export const mayStandSideBySide = (window: { width: number; height: number }, desktop: boolean): boolean =>
  desktop || Math.min(window.width, window.height) >= TABLET_SIDE;

/**
 * The width of the Postfach's list where the mail stands beside it (Philip, 23.12.: "The list on the left, the mail on the right"),
 * for a page `width` points wide: about a third, so 372 beside 788 pt on a 13" iPad with the sidebar and 300 beside 444 upright.
 * Null where both don't fit; they need more room at larger text sizes.
 */
export function mailListWidth(width: number, fontScale: number): number | null {
  const scale = Math.min(Math.max(fontScale, 1), 2);
  if (width < (LIST_MIN + MAIL_MIN) * scale) return null;
  return Math.round(Math.min(LIST_MAX * scale, Math.max(LIST_MIN * scale, width * LIST_SHARE)));
}
