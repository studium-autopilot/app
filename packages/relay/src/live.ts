/**
 * The live channel's words (`GET /v1/sync/live`, a WebSocket): the server tells a device that is open that another one changed the
 * space's files and how many of the student's other devices are open too. Nothing else crosses it, no name, label or content: the
 * device answers by listing, as at every sync, so a message lost costs time and never data.
 */
export const LIVE_ROUTE = "live";
/** The device's sign of life and its answer, which the server gives without waking the space's hub. */
export const LIVE_PING = "ping";
export const LIVE_PONG = "pong";
/**
 * A device whose sign of life (every 45 s, packages/bridge `live.ts`) hasn't come for this long counts as gone: a phone that lost
 * its network closes nothing, and while it counted as open the student's other devices would hurry their uploads for nobody.
 */
export const LIVE_GONE_MS = 150_000;
/**
 * The hub ends the line: this device opened a newer one, or was taken out of the space. Said in a last message (`LiveMessage.end`)
 * and as the close's code: Node reports a close only once the connection under it is gone, which can take long.
 */
export const LIVE_REPLACED = 4000;
export const LIVE_REMOVED = 4001;

export interface LiveMessage {
  /** The space's `list_seq` now: a device whose listing has it holds everything. */
  seq?: number;
  /** How many other devices of the space are open. */
  others?: number;
  /** The hub closes this line now, and why (`LIVE_REPLACED`, `LIVE_REMOVED`). */
  end?: number;
}

const count = (value: unknown): value is number => Number.isSafeInteger(value) && (value as number) >= 0;

/** `unknown`: nothing this app knows (a newer server's word), to be skipped, not guessed at. */
export type LiveWord = { kind: "message"; message: LiveMessage } | { kind: "unknown" };

/** What the server said in `text`. */
export function liveMessageOf(text: string): LiveWord {
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    return { kind: "unknown" };
  }
  if (typeof value !== "object" || value === null) return { kind: "unknown" };
  const { seq, others, end } = value as Record<string, unknown>;
  const message = {
    ...(count(seq) ? { seq } : {}),
    ...(count(others) ? { others } : {}),
    ...(count(end) ? { end } : {}),
  };
  return Object.keys(message).length > 0 ? { kind: "message", message } : { kind: "unknown" };
}
