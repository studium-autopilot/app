/**
 * A device's credential: `Authorization: Bearer <space>.<slot>.<T>`, checked with one D1 read and a constant-time compare of
 * the token's hash. A slot without a row was removed (or its space deleted): 401 `removed`, which the app shows as such. Any
 * other mismatch is 401 `unauthorized`. Neither writes anything. A device seen on an earlier day gets its day written (once a
 * day), unless the request writes its row anyway (a PUT's claim); that write takes the device's counts this isolate held.
 * A device past its day's requests or rows read (`DEVICE_BUDGETS`, UTC day) is 429 until 00:00 UTC; the request that finds it so
 * writes its counts once, so every isolate refuses it from its row. A device of an `open` space is 503 `relay_paused` once those
 * spaces used up their share of the day (`OPEN_SHARE`), but may still leave: it can remove itself or delete the space, each once.
 */
import { isRelayId } from "../parts";
import { DEVICE_BUDGETS } from "./budgets";
import { nextUtcMidnight, secondsUntil, today, utcDay, type DeviceCounts, type RelayDeps } from "./deps";
import { refusal, type RelayRequest, type RelayResponse } from "./http";
import { isToken, sameText, tokenHash } from "./ids";
import { rowsOf } from "./storage";

export interface Device {
  space: string;
  slot: string;
  /** The space's `list_seq`, read with the device. */
  listSeq: number;
  /** Its space is of class `open` and their share of the day is used up: this request only lets it leave. */
  waits: boolean;
}

export type Auth = { kind: "device"; device: Device } | { kind: "refused"; response: RelayResponse };

const unauthorized = (): Auth => ({
  kind: "refused",
  response: refusal(401, "unauthorized", {}, { "www-authenticate": "Bearer" }),
});

function credentialOf(request: RelayRequest): { space: string; slot: string; token: string } | null {
  const match = /^Bearer ([^.\s]+)\.([^.\s]+)\.([^.\s]+)$/.exec((request.header("authorization") ?? "").trim());
  if (!match) return null;
  const [, space = "", slot = "", token = ""] = match;
  return isRelayId(space) && isRelayId(slot) && isToken(token) ? { space, slot, token } : null;
}

type Row = {
  token_hash: string;
  seen_day: string;
  use_day: string | null;
  requests: number;
  rows_read: number;
  list_seq: number;
  class: string;
};

const DEVICE = `SELECT d.token_hash, d.seen_day, d.use_day, d.requests, d.rows_read, s.list_seq, s.class
  FROM relay_device d JOIN relay_space s ON s.id = d.space WHERE d.space = ?1 AND d.slot = ?2`;
/** The device's counts of `?3` (a UTC day): this isolate's `?4`, `?5` added to what the row holds for that day. */
export const ADD_COUNTS =
  "requests = CASE WHEN use_day = ?3 THEN requests + ?4 ELSE ?4 END, rows_read = CASE WHEN use_day = ?3 THEN rows_read + ?5 ELSE ?5 END, use_day = ?3";

/** Which cap the device's counts of the day reach, with the row's; null when neither. */
function capOf(row: Row, held: DeviceCounts): string | null {
  const stored = row.use_day === held.day ? row : { requests: 0, rows_read: 0 };
  if (stored.requests + held.requests > DEVICE_BUDGETS.requests) return "device_requests";
  if (stored.rows_read + held.rowsRead >= DEVICE_BUDGETS.rowsRead) return "device_rows_read";
  return null;
}

/**
 * The device behind the request's credential. `touch: false` leaves the last-seen day to the caller's own write; `leaving` lets a
 * device of an `open` space through although their share of the day is used up: to delete the space (`space`), or to remove the
 * device in that slot, only where it is its own. Removing another, or none, could be asked over and over.
 */
export async function authenticate(
  deps: RelayDeps,
  request: RelayRequest,
  options: { touch?: boolean; leaving?: "space" | { slot: string } } = {},
): Promise<Auth> {
  const credential = credentialOf(request);
  if (credential === null) return unauthorized();
  const { space, slot, token } = credential;
  const [row] = await rowsOf<Row>(deps.db.prepare(DEVICE).bind(space, slot));
  if (!row) return { kind: "refused", response: refusal(401, "removed") };
  if (!sameText(row.token_hash, await tokenHash(deps.platform, space, slot, token))) return unauthorized();
  const waits = row.class === "open" && deps.usage?.openPaused === true;
  if (row.class === "open") {
    const leaves = options.leaving === "space" || options.leaving?.slot === slot;
    // Before it counts as the device's: refused, it is one of the requests that can't use up the devices' share (`relay.ts`).
    if (waits && !leaves) {
      const retry = { "retry-after": secondsUntil(deps, nextUtcMidnight(deps)) };
      return { kind: "refused", response: refusal(503, "relay_paused", {}, retry) };
    }
    deps.usage?.open();
  }
  const held = deps.usage?.authenticated(space, slot) ?? { day: utcDay(deps), requests: 0, rowsRead: 0 };
  const cap = capOf(row, held);
  if (cap !== null) {
    const until = nextUtcMidnight(deps);
    await deps.db
      .prepare(`UPDATE relay_device SET ${ADD_COUNTS} WHERE space = ?1 AND slot = ?2`)
      .bind(space, slot, held.day, held.requests, held.rowsRead)
      .run();
    deps.usage?.written(space, slot, held);
    deps.usage?.capped(space, slot, until, cap);
    return {
      kind: "refused",
      response: refusal(
        429,
        cap,
        { max: cap === "device_requests" ? DEVICE_BUDGETS.requests : DEVICE_BUDGETS.rowsRead },
        { "retry-after": secondsUntil(deps, until) },
      ),
    };
  }
  const day = today(deps);
  if (options.touch !== false && row.seen_day !== day) {
    await deps.db
      .prepare(`UPDATE relay_device SET seen_day = ?6, ${ADD_COUNTS} WHERE space = ?1 AND slot = ?2`)
      .bind(space, slot, held.day, held.requests, held.rowsRead, day)
      .run();
    deps.usage?.written(space, slot, held);
  }
  return { kind: "device", device: { space, slot, listSeq: row.list_seq, waits } };
}
