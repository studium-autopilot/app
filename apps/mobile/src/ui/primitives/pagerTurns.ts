/** Without a new scroll event for this long the pages have come to rest: web and Windows send no event for it. */
export const RESTS_MS = 120;
/** Pages rolling to one that was asked for may stall this long (a slow Android tablet drawing it) before they count as stuck. */
export const STUCK_MS = 1000;

/**
 * Which page a `Pager` shows, and when a swipe has turned it: once the pages rest and no finger is on them. A page its parent
 * asks for wins over a swipe still on its way ("Heute", pressed while next week rolled in, was undone by it), and until they get
 * there no pause on the way counts as a turn: a slow tablet's title went back to November while the month rolled on to December.
 */
export function pagerTurns(start: number) {
  let shown = start;
  let dragging = false;
  /** On their way to the page that was asked for. */
  let sent = false;
  let gone = false;
  let rest: ReturnType<typeof setTimeout> | null = null;
  const forget = () => {
    if (rest) clearTimeout(rest);
    rest = null;
  };
  return {
    drag: (on: boolean) => {
      dragging = on;
      if (on) sent = false;
    },
    /**
     * The pages stand at `page`; `onTurn` once they stay there, or `onStuck` with the page that was asked for where they never
     * got to it. False where the pages are gone and it counts for nothing.
     */
    stands: (page: number, onTurn: (page: number) => void, onStuck: (page: number) => void): boolean => {
      if (gone) return false;
      forget();
      if (page === shown) sent = false;
      rest = setTimeout(
        () => {
          rest = null;
          if (dragging || page === shown) return;
          if (sent) return onStuck(shown);
          shown = page;
          onTurn(page);
        },
        sent ? STUCK_MS : RESTS_MS,
      );
      return true;
    },
    shows: (page: number): boolean => shown === page,
    /** The parent's page: how many pages away the one before was. */
    ask: (page: number): number => {
      const away = Math.abs(shown - page);
      // Nothing moves for a page already at rest in sight, so nothing would say that it got there.
      sent = away > 0 || rest !== null;
      forget();
      shown = page;
      return away;
    },
    /** The web reports a last scroll 100 ms after the pages were taken away, at 0: laid out anew, the month went to its first page. */
    leave: () => {
      gone = true;
      forget();
    },
    arrive: () => {
      gone = false;
    },
  };
}
