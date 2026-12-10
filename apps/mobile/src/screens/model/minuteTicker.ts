/**
 * One clock for every screen that shows "now" (`useNow`): a single minute's interval and a single listener for the app's return
 * from the background, shared by all who listen, running only while one does. Each screen had its own (80 of them on Heute with
 * its rows), and they ticked a few milliseconds apart, so a minute redrew the page many times over.
 */
export interface Ticker {
  subscribe: (listener: () => void) => () => void;
  /** Moves on each minute and on each return to the front; the screens re-render when it does. */
  tick: () => number;
}

export interface TickerDeps {
  every: (run: () => void, ms: number) => () => void;
  onActive: (run: () => void) => () => void;
}

export const MINUTE_MS = 60_000;

export function minuteTicker(deps: TickerDeps): Ticker {
  const listeners = new Set<() => void>();
  let count = 0;
  let stop: (() => void) | null = null;
  const advance = () => {
    count += 1;
    for (const listener of listeners) listener();
  };
  return {
    subscribe(listener) {
      listeners.add(listener);
      if (!stop) {
        const stopInterval = deps.every(advance, MINUTE_MS);
        const stopActive = deps.onActive(advance);
        stop = () => {
          stopInterval();
          stopActive();
        };
      }
      return () => {
        listeners.delete(listener);
        if (listeners.size === 0 && stop) {
          stop();
          stop = null;
        }
      };
    },
    tick: () => count,
  };
}
