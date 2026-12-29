/**
 * The code sheet's watch for the assistant (`AssistantSheet`): while its code is up and unused, the connections every few seconds
 * (`GET /v1/link`, no write on the server), so the one the code makes shows and raises "Warst du das?" (docs/connector.md › The
 * app side). A code that ran out or brought its connection is asked about no more: an iPad left on its stand with the sheet open
 * would otherwise ask 720 times an hour. The sheet stops it in the background too, and starts it again in front.
 */
import type { Connection } from "@studium-autopilot/connector/client";
import { pairingLine } from "./assistantText";

export const POLL_MS = 5_000;
/** The expiry's redraw comes this much after the code's end, so the sheet's clock reads it as run out. */
const AFTER_EXPIRY_MS = 250;

export interface CodeWatch {
  expiresAt: number;
  /** The connections there were when the code came: any other one came with it (`pairingLine`). */
  before: ReadonlySet<string>;
  /**
   * Asked right away, not after `POLL_MS`, and also when the code ran out meanwhile: the student comes back from the assistant and
   * may have used it there.
   */
  atOnce?: boolean;
  now(): number;
  /** The connections as the server lists them now (the last ones heard when it doesn't answer). */
  poll(): Promise<readonly Connection[]>;
  /** The code ran out: the sheet draws it as "Abgelaufen". */
  expired(): void;
}

/** Starts the watch; what it returns stops it (the sheet closes, the app goes to the background). */
export function watchCode(watch: CodeWatch): () => void {
  if (watch.now() >= watch.expiresAt) {
    if (watch.atOnce) void watch.poll().catch(() => undefined);
    return () => undefined;
  }
  const stop = () => {
    clearInterval(every);
    clearTimeout(end);
  };
  const ask = () =>
    void watch.poll().then(
      (connections) => {
        if (pairingLine(connections, watch.before).connected) stop();
      },
      () => undefined,
    );
  const every = setInterval(ask, POLL_MS);
  const end = setTimeout(
    () => {
      stop();
      watch.expired();
    },
    watch.expiresAt - watch.now() + AFTER_EXPIRY_MS,
  );
  if (watch.atOnce) ask();
  return stop;
}
