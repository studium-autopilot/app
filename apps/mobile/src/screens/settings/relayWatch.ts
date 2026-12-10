/**
 * The code card's watch for the new device (`RelayCode`, docs/sync.md › The relay's switch): while the code is up and nobody came
 * with it, the device list every 3 s in the first minute, then every 15 s, each asked with `If-None-Match` (a 304 reads two rows on
 * the server). It stops at the first join and when the code runs out: at most 56 asks a code, well inside a device's 400 requests
 * a day. The sheet stops it in the background too, and starts it again in front.
 */
export const FAST_MS = 3_000;
export const FAST_FOR_MS = 60_000;
export const SLOW_MS = 15_000;
/** The expiry's redraw comes this much after the code's end, so the card's clock reads it as run out. */
const AFTER_EXPIRY_MS = 250;

export interface JoinWatch {
  /** When the code came: the first minute is asked often. */
  startedAt: number;
  expiresAt: number;
  now(): number;
  /** Asks the server; true once a device came with the code. A failed ask counts as none. */
  poll(): Promise<boolean>;
  /** The code ran out: the card draws it as "Abgelaufen". */
  expired(): void;
}

/** Starts the watch; what it returns stops it. */
export function watchJoin(watch: JoinWatch): () => void {
  let timer: ReturnType<typeof setTimeout> | null = null;
  let stopped = false;
  const stop = () => {
    stopped = true;
    if (timer) clearTimeout(timer);
    timer = null;
  };
  const next = () => {
    if (stopped) return;
    const now = watch.now();
    if (now >= watch.expiresAt) {
      stop();
      watch.expired();
      return;
    }
    const every = now - watch.startedAt < FAST_FOR_MS ? FAST_MS : SLOW_MS;
    const until = watch.expiresAt - now;
    timer = setTimeout(
      () => {
        if (watch.now() >= watch.expiresAt) return next();
        void watch.poll().then(
          (joined) => (joined ? stop() : next()),
          () => next(),
        );
      },
      every <= until ? every : until + AFTER_EXPIRY_MS,
    );
  };
  next();
  return stop;
}
