/**
 * The Windows app's sync when the student comes back (design §4, N10): the relay sends no word of other devices' changes and
 * Windows gets no poll, so a window that stayed open while the student worked on the phone asks the page for a sync when input
 * returns after at least 5 minutes idle, or the PC wakes or is unlocked, at most once in 5 minutes; and when the window gets the
 * focus, at most once in 5 minutes too: a student who switches windows all day would otherwise pass the device's 400 requests a
 * day (docs/relay.md › Limits) with a sync each minute. The check is a local timer on `powerMonitor`'s idle time: it
 * sends nothing anywhere, it only asks the page (`DesktopRelay.onSyncRequest`), whose sync runs only while the relay is on.
 */
import { WINDOW_SYNC_EVERY_MS } from "../../../../mobile/src/native/desktopBridge";

/** Idle this long, then input: the student was away. */
export const AWAY_MS = 5 * 60_000;
/** How often the idle time is read. */
export const CHECK_MS = 15_000;
/** A return asks at most this often. */
export const RETURN_EVERY_MS = 5 * 60_000;
/** The window's focus asks at most this often: as often as the page shown again syncs. */
export const FOCUS_EVERY_MS = WINDOW_SYNC_EVERY_MS;

export interface IdleSyncDeps {
  /** `powerMonitor.getSystemIdleTime()`: seconds since the last input. */
  idleSeconds(): number;
  now(): number;
  /** The app's window has the focus. */
  focused(): boolean;
  /** Asks the page for a sync; sends nothing itself. */
  request(): void;
  setInterval(run: () => void, ms: number): unknown;
  clearInterval(timer: unknown): void;
}

export interface IdleSync {
  /** The PC woke from sleep or was unlocked: the next input counts as a return. */
  away(): void;
  /** The window got the focus. */
  focus(): void;
  stop(): void;
}

export function idleSync(deps: IdleSyncDeps): IdleSync {
  let wasAway = false;
  let lastReturn: number | null = null;
  let lastFocus: number | null = null;
  /** Whether `every` has passed since `last`; a clock set back counts as passed. */
  const due = (last: number | null, every: number, now: number) => last === null || now < last || now - last >= every;

  const check = () => {
    if (deps.idleSeconds() * 1000 >= AWAY_MS) {
      wasAway = true;
      return;
    }
    if (!wasAway) return;
    wasAway = false;
    const now = deps.now();
    // A window in the background syncs when it gets the focus, not while the student works elsewhere.
    if (!deps.focused() || !due(lastReturn, RETURN_EVERY_MS, now)) return;
    lastReturn = now;
    deps.request();
  };
  const timer = deps.setInterval(check, CHECK_MS);

  return {
    away() {
      wasAway = true;
    },
    focus() {
      const now = deps.now();
      if (!due(lastFocus, FOCUS_EVERY_MS, now)) return;
      lastFocus = now;
      deps.request();
    },
    stop() {
      deps.clearInterval(timer);
    },
  };
}
