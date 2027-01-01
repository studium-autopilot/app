/** Without a new scroll event for this long the pages have come to rest: web and Windows send no event for it. */
export const RESTS_MS = 120;

/**
 * Which page a `Pager` shows, and when a swipe has turned it: once the pages rest and no finger is on them. A page its parent
 * asks for wins over a swipe still on its way ("Heute", pressed while next week rolled in, was undone by it).
 */
export function pagerTurns(start: number) {
  let shown = start;
  let dragging = false;
  let gone = false;
  let rest: ReturnType<typeof setTimeout> | null = null;
  const forget = () => {
    if (rest) clearTimeout(rest);
    rest = null;
  };
  return {
    drag: (on: boolean) => {
      dragging = on;
    },
    /** The pages stand at `page`; `onTurn` once they stay there. False where the pages are gone and it counts for nothing. */
    stands: (page: number, onTurn: (page: number) => void): boolean => {
      if (gone) return false;
      forget();
      rest = setTimeout(() => {
        if (dragging || page === shown) return;
        shown = page;
        onTurn(page);
      }, RESTS_MS);
      return true;
    },
    shows: (page: number): boolean => shown === page,
    /** The parent's page: how many pages away the one before was. */
    ask: (page: number): number => {
      forget();
      const away = Math.abs(shown - page);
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
