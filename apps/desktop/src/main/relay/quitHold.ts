/**
 * The window's close waits for the relay's uploads, at most 5 s (design D1-10): the relay writes a minute after the last change, so
 * a student who closes the app right after a change would otherwise leave it on this PC until the next start. The page is asked to
 * send what waits (`DesktopRelay.onQuitting`, the store's flush); the close then waits for that and for every upload in flight, and
 * goes on at 5 s whatever is still running. A PC in no space closes at once: there is nothing to send. Closing the window quits the
 * app (`window-all-closed`), and an app's quit closes its window first, so this one hold covers both.
 */

export const QUIT_HOLD_MS = 5_000;

export interface QuitHoldDeps {
  /** Whether anything could be sent: this PC is in a space. */
  inSpace(): Promise<boolean>;
  /** Asks the page to send what waits; it answers through `flushed`. */
  askFlush(): void;
  /** Ends when no upload runs. */
  uploadsDone(): Promise<void>;
  /** Ends after `ms`, or at once when `signal` fires; its timer goes then, so nothing is left waiting once the hold ended. */
  sleep(ms: number, signal: AbortSignal): Promise<void>;
}

export interface QuitHold {
  /** Ends when what waited is sent, or after `QUIT_HOLD_MS`. */
  hold(): Promise<void>;
  /** The page's answer to `askFlush`. */
  flushed(): void;
}

export function quitHold(deps: QuitHoldDeps): QuitHold {
  let answer: (() => void) | null = null;
  return {
    async hold() {
      const work = (async () => {
        if (!(await deps.inSpace())) return;
        const answered = new Promise<void>((resolve) => (answer = resolve));
        deps.askFlush();
        await answered;
        await deps.uploadsDone();
      })().catch(() => undefined);
      const limit = new AbortController();
      await Promise.race([work, deps.sleep(QUIT_HOLD_MS, limit.signal)]);
      limit.abort();
      answer = null;
    },
    flushed() {
      answer?.();
    },
  };
}

/** What of a `BrowserWindow` the hold uses. */
export interface ClosingWindow {
  on(event: "close", listener: (event: { preventDefault(): void }) => void): void;
  close(): void;
  isDestroyed(): boolean;
}

/**
 * Holds the window's first close until `hold` ends, then closes it; a close while it holds waits for the same. The answer is for a
 * window that stayed open after all: the next close is held again.
 */
export function holdClose(window: ClosingWindow, hold: () => Promise<void>): { stayedOpen(): void } {
  let state: "open" | "holding" | "closing" = "open";
  window.on("close", (event) => {
    if (state === "closing") return;
    event.preventDefault();
    if (state === "holding") return;
    state = "holding";
    void hold().finally(() => {
      state = "closing";
      // Windows may have destroyed it meanwhile (the session ending): closing it then would throw.
      if (!window.isDestroyed()) window.close();
    });
  });
  return { stayedOpen: () => void (state = "open") };
}
