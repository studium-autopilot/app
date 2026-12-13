/**
 * Symbol sizes by role (docs/design.md › Type, shape, spacing): every `Icon` and symbol `Image` takes its size from here, so the
 * same role is drawn at the same size on every screen (a row's chevron, a header action, a symbol in a disc).
 */
export const ICON = {
  /** Marks inside a line of text: a pill's symbol, ⓘ, the chevron after an accent link. */
  inline: 11,
  /** A row's chevron, a disclosure ⌃⌄, the menu mark ⌃⌄. */
  chevron: 13,
  /** A symbol inside a disc or block at a row's start, a row's end symbol (safari, map). */
  symbol: 15,
  /** A bare symbol at a row's start, in a button, a search field, the ≡ list's pages. */
  row: 17,
  /** Header actions, back ‹, the ‹ › of a week or month, a learning session's bar. */
  bar: 20,
  /** The check circles of rows. */
  check: 24,
  /** The one large mark of an outcome (a session's end, a confirmed link). */
  hero: 44,
} as const;
