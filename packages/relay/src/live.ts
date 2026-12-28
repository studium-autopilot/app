/**
 * The live channel's words (`GET /v1/sync/live`, a WebSocket): the server tells a device that is open that another one changed the
 * space's files and how many of the student's other devices are open too. Nothing else crosses it, no name, label or content: the
 * device answers by listing, as at every sync, so a message lost costs time and never data.
 */
export const LIVE_ROUTE = "live";
/** The device's sign of life and its answer, which the server gives without waking the space's hub. */
export const LIVE_PING = "ping";
export const LIVE_PONG = "pong";
/** The hub closed the socket: this device opened a newer one, or was taken out of the space. */
export const LIVE_REPLACED = 4000;
export const LIVE_REMOVED = 4001;

export interface LiveMessage {
  /** The space's `list_seq` now: a device whose listing has it holds everything. */
  seq?: number;
  /** How many other devices of the space are open. */
  others?: number;
}

const count = (value: unknown): value is number => Number.isSafeInteger(value) && (value as number) >= 0;

/** The message in `text`; null when it is none (a newer server's word is skipped, not guessed at). */
export function liveMessageOf(text: string): LiveMessage | null {
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    return null;
  }
  if (typeof value !== "object" || value === null) return null;
  const { seq, others } = value as Record<string, unknown>;
  const message = { ...(count(seq) ? { seq } : {}), ...(count(others) ? { others } : {}) };
  return Object.keys(message).length > 0 ? message : null;
}
