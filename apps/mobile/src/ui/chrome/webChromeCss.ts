/** The colours the browser's own parts take from the theme. */
export interface ChromeColours {
  /** The scroll bar's thumb. */
  thumb: string;
  /** The keyboard focus ring. */
  focus: string;
  /** The line inside the ring, apart from it: a ring in the accent alone vanished on a button filled with the accent. */
  gap: string;
}

/** As wide as `RefreshButton`'s own ring. */
const RING = 2;

/**
 * The page's stylesheet for what the browser draws itself, in the Windows app and the web export (`WebChrome.web.tsx`):
 * - Scroll bars thin, the thumb in the theme's faint colour on no track, without Windows' arrow buttons and grey trough, which
 *   stood beside every page as the only part not in the app's colours.
 * - The keyboard focus ring in the app's accent with a line of the card's colour inside it, so it shows on a card and on a button
 *   filled with the accent alike; inside the element's edge (it follows the corners and a card's clipping cuts it off nowhere), and
 *   only where the keyboard moved it (`:focus-visible`): the browser's own ring came in the system's accent colour and stood
 *   outside a row, past its card's rounded edge.
 * - No ring round a container the app focuses itself (a sheet's panel: `tabindex="-1"`), which no key reached.
 * - A search field's ring round the field (`role="search"`, `SearchField`), along its rounded edge, not round the square text box
 *   inside it; its clear button keeps a ring of its own.
 */
export function webChromeCss({ thumb, focus, gap }: ChromeColours): string {
  return [
    `* { scrollbar-width: thin; scrollbar-color: ${thumb} transparent; }`,
    `:focus { outline: none; }`,
    `:focus-visible { outline: ${RING}px solid ${focus}; outline-offset: -${RING}px; box-shadow: inset 0 0 0 ${2 * RING}px ${gap}; }`,
    `[tabindex="-1"]:focus-visible { outline: none; box-shadow: none; }`,
    `[data-own-focus]:focus-visible { outline: none; box-shadow: none; }`,
    `[role="search"] input:focus-visible { outline: none; box-shadow: none; }`,
    `[role="search"]:has(input:focus-visible) { outline: ${RING}px solid ${focus}; outline-offset: -${RING}px; box-shadow: inset 0 0 0 ${2 * RING}px ${gap}; }`,
  ].join("\n");
}
