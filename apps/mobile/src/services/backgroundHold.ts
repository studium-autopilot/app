/**
 * What the app does with the time iOS gives it after the student left (about half a minute, `native/backgroundTime.ts`): a refresh
 * and its uploads run on to their end. Where the documents need longer, they stop a little before the time is up, so files and
 * database are at rest when iOS suspends the app, and the refresh goes on when the student comes back. Without the module (Android,
 * the Windows app) nothing is held and nothing is stopped.
 */
export interface BackgroundTime {
  /** Asks for the time; `end` gives it back. Both without effect on work that ends in front. */
  begin(): Promise<number>;
  end(id: number): Promise<void>;
  /** Milliseconds left in the background; null in front. */
  remainingMs(): Promise<number | null>;
}

/** What a running download needs to stop, delete its temporary file and put its row back. */
const STOP_BEFORE_MS = 5_000;

export interface BackgroundHold {
  /** Runs `work` to its end also when the student leaves. */
  during<T>(work: () => Promise<T>): Promise<T>;
  /**
   * The signal for a refresh that starts now: fires when the time after leaving is nearly up, also for one that waited for
   * another to end and starts with the student already gone.
   */
  signal(): AbortSignal;
  /** The refresh ended: nothing is left to stop, whenever the student comes back. */
  settled(): void;
  /** The app went to the background. */
  left(): Promise<void>;
  /** The app is in front again; true when a refresh was stopped while it was away. */
  returned(): boolean;
}

export function backgroundHold(time: BackgroundTime | null, report: (error: unknown) => void): BackgroundHold {
  let stop = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  let away = false;
  /** While the app is away: when a refresh has to stop. */
  let stopAt: number | null = null;
  let over = true;
  let cut = false;
  const arm = () => {
    clearTimeout(timer);
    if (over || stopAt === null) return;
    timer = setTimeout(
      () => {
        cut = true;
        stop.abort();
      },
      Math.max(0, stopAt - Date.now()),
    );
  };
  return {
    async during(work) {
      // Asked for at the start, as iOS wants it: on leaving, it may already be suspending the app.
      const id = time ? await time.begin().catch((error: unknown) => (report(error), null)) : null;
      try {
        return await work();
      } finally {
        if (time && id !== null) void time.end(id).catch(report);
      }
    },
    signal() {
      over = false;
      if (stop.signal.aborted) stop = new AbortController();
      arm();
      return stop.signal;
    },
    settled() {
      over = true;
      clearTimeout(timer);
    },
    async left() {
      away = true;
      if (!time) return;
      const left = await time.remainingMs().catch(() => null);
      if (left === null || !away) return;
      stopAt = Date.now() + left - STOP_BEFORE_MS;
      arm();
    },
    returned() {
      away = false;
      stopAt = null;
      clearTimeout(timer);
      const stopped = cut;
      cut = false;
      return stopped;
    },
  };
}
