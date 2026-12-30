/**
 * A PUT's claim (design §3, step 1): one D1 batch checks and takes everything, or nothing. Its first statement carries every
 * check (the space's and the device's PUTs today, the file count, the bytes against the space's cap and the relay's, and that no
 * live claim holds the pathId) and raises the space's `seq`, which is the new version, marking the space row with this claim's
 * token. The device row (its PUTs and last-seen day), the totals row and the file row are written only where that mark is, so of
 * two claims at once each is whole or absent. The file row then holds `pending = {seq, size, deadline}` and books the larger of
 * its old and new size. Counts are kept on the rows: the claim reads its own file row by key and never counts file rows.
 * A claim whose deadline passed more than a minute ago is taken over; a live one makes the next claim 409 `busy`.
 * The relay's PUTs of the UTC day stop exactly at its Class A budget (503 `relay_paused`, scope `writes`), and the device row
 * takes the device's counts this isolate held (design §3a), since the claim writes it anyway. A space of class `open` has its
 * own, lower caps of files, bytes and PUTs (`OPEN`) until an attested device joins; a lone space's 1 MB holds for every class.
 */
import { BUDGETS } from "./budgets";
import { nextUtcMidnight, secondsUntil, today, untilTomorrow, utcDay, type RelayDeps } from "./deps";
import { refusal, type RelayResponse } from "./http";
import { newId } from "./ids";
import { LIMITS, OPEN, TIMES } from "./limits";
import { bound, rowsOf, type RelayValue } from "./storage";

export interface ClaimInput {
  space: string;
  slot: string;
  path: string;
  size: number;
}

/** `left`: the uploads this device may still make today, the space's share counted too. */
export type Claim =
  | { kind: "claimed"; version: number; until: number; left: number }
  | { kind: "refused"; response: RelayResponse };

const FILE = "SELECT %s FROM relay_file WHERE space = ?1 AND path = ?2";
const file = (what: string) => FILE.replace("%s", what);
/** What this PUT adds to the bytes booked: only growth is refused, so a PUT that adds none passes the byte checks. */
const GROWTH = `max(0, ?4 - coalesce((${file("booked")}), 0))`;
const MARKED = "EXISTS (SELECT 1 FROM relay_space WHERE id = ?1 AND claim = ?6)";

const CLAIM_SPACE = `UPDATE relay_space SET seq = seq + 1, claim = ?6,
    puts = CASE WHEN put_day = ?5 THEN puts + 1 ELSE 1 END, put_day = ?5,
    files = CASE WHEN EXISTS (${file("1")}) THEN files ELSE files + 1 END,
    bytes = bytes + ${GROWTH}
  WHERE id = ?1
    AND (put_day IS NOT ?5 OR puts < CASE WHEN class = 'open' THEN ?19 ELSE ?11 END)
    AND NOT EXISTS (${file("1")} AND pending_seq IS NOT NULL AND pending_until >= ?7)
    AND (files < CASE WHEN class = 'open' THEN ?21 ELSE ?13 END OR EXISTS (${file("1")}))
    AND (${GROWTH} = 0 OR bytes + ${GROWTH} <= CASE WHEN devices < 2 THEN ?8 WHEN class = 'open' THEN ?20 ELSE ?9 END)
    AND (${GROWTH} = 0 OR (SELECT bytes FROM relay_totals WHERE id = 1) + ${GROWTH} <= ?10)
    AND EXISTS (SELECT 1 FROM relay_device WHERE space = ?1 AND slot = ?3 AND (put_day IS NOT ?5 OR puts < ?12))
    AND (SELECT CASE WHEN put_day = ?15 THEN puts ELSE 0 END FROM relay_totals WHERE id = 1) < ?16
  RETURNING seq, puts, class`;
const CLAIM_DEVICE = `UPDATE relay_device SET puts = CASE WHEN put_day = ?5 THEN puts + 1 ELSE 1 END, put_day = ?5, seen_day = ?5,
    requests = CASE WHEN use_day = ?15 THEN requests + ?17 ELSE ?17 END, rows_read = CASE WHEN use_day = ?15 THEN rows_read + ?18 ELSE ?18 END, use_day = ?15
  WHERE space = ?1 AND slot = ?3 AND ${MARKED} RETURNING puts`;
const CLAIM_TOTALS = `UPDATE relay_totals SET bytes = bytes + ${GROWTH}, puts = CASE WHEN put_day = ?15 THEN puts + 1 ELSE 1 END,
    open_puts = CASE WHEN put_day = ?15 THEN open_puts ELSE 0 END + (SELECT class = 'open' FROM relay_space WHERE id = ?1), put_day = ?15
  WHERE id = 1 AND ${MARKED}`;
const CLAIM_FILE = `INSERT INTO relay_file (space, path, booked, pending_seq, pending_size, pending_until)
  SELECT ?1, ?2, ?4, seq, ?4, ?14 FROM relay_space WHERE id = ?1 AND claim = ?6
  ON CONFLICT (space, path) DO UPDATE SET booked = max(booked, excluded.booked), pending_seq = excluded.pending_seq,
    pending_size = excluded.pending_size, pending_until = excluded.pending_until`;

export async function claimFile(deps: RelayDeps, input: ClaimInput): Promise<Claim> {
  const now = deps.clock.now();
  const until = now + TIMES.claimMs;
  const day = utcDay(deps);
  const held = deps.usage?.pending(input.space, input.slot) ?? { day, requests: 0, rowsRead: 0 };
  const counts = held.day === day ? held : { day, requests: 0, rowsRead: 0 };
  const values: RelayValue[] = [
    input.space,
    input.path,
    input.slot,
    input.size,
    today(deps),
    newId(deps.platform),
    now - TIMES.takeoverMs,
    LIMITS.loneBytes,
    LIMITS.spaceBytes,
    LIMITS.relayBytes,
    LIMITS.spacePuts,
    LIMITS.devicePuts,
    LIMITS.files,
    until,
    day,
    BUDGETS.classA,
    counts.requests,
    counts.rowsRead,
    OPEN.spacePuts,
    OPEN.spaceBytes,
    OPEN.files,
  ];
  const [space, device] = await deps.db.batch(
    [CLAIM_SPACE, CLAIM_DEVICE, CLAIM_TOTALS, CLAIM_FILE].map((sql) => bound(deps.db, sql, values)),
  );
  const claimed = space?.results?.[0] as { seq?: number; puts?: number; class?: string } | undefined;
  const version = claimed?.seq;
  if (version !== undefined) {
    const own = (device?.results?.[0] as { puts?: number } | undefined)?.puts ?? 0;
    const shared = claimed?.class === "open" ? OPEN.spacePuts : LIMITS.spacePuts;
    const left = Math.max(0, Math.min(LIMITS.devicePuts - own, shared - (claimed?.puts ?? 0)));
    deps.usage?.written(input.space, input.slot, counts);
    return { kind: "claimed", version, until, left };
  }
  return { kind: "refused", response: await whyRefused(deps, input, now) };
}

type State = {
  class: string;
  devices: number;
  files: number;
  bytes: number;
  put_day: string | null;
  puts: number;
  device_day: string | null;
  device_puts: number | null;
  known: number;
  booked: number | null;
  pending_seq: number | null;
  pending_until: number | null;
  relay_bytes: number;
  relay_put_day: string | null;
  relay_puts: number;
};

/** Read only after a refusal: which check stopped the claim, as the answer the app maps. A race explains nothing: `busy`. */
async function whyRefused(deps: RelayDeps, input: ClaimInput, now: number): Promise<RelayResponse> {
  const [state] = await rowsOf<State>(
    deps.db
      .prepare(
        `SELECT s.class, s.devices, s.files, s.bytes, s.put_day, s.puts, d.put_day AS device_day, d.puts AS device_puts, f.path IS NOT NULL AS known,
           f.booked, f.pending_seq, f.pending_until, t.bytes AS relay_bytes, t.put_day AS relay_put_day, t.puts AS relay_puts
         FROM relay_space s JOIN relay_totals t ON t.id = 1
           LEFT JOIN relay_device d ON d.space = s.id AND d.slot = ?2 LEFT JOIN relay_file f ON f.space = s.id AND f.path = ?3
         WHERE s.id = ?1`,
      )
      .bind(input.space, input.slot, input.path),
  );
  if (!state || state.device_puts === null) return refusal(401, "removed");
  const day = today(deps);
  if (state.pending_seq !== null && (state.pending_until ?? 0) >= now - TIMES.takeoverMs) return refusal(409, "busy");
  if (state.relay_put_day === utcDay(deps) && state.relay_puts >= BUDGETS.classA) {
    return refusal(
      503,
      "relay_paused",
      { scope: "writes" },
      { "retry-after": secondsUntil(deps, nextUtcMidnight(deps)) },
    );
  }
  const later = { "retry-after": untilTomorrow(deps) };
  if (state.device_day === day && state.device_puts >= LIMITS.devicePuts)
    return refusal(429, "device_puts", { max: LIMITS.devicePuts }, later);
  const open = state.class === "open";
  // An `open` space says so, so the device can tell its student what lifts the limit.
  const which = open ? { open: true } : {};
  const spacePuts = open ? OPEN.spacePuts : LIMITS.spacePuts;
  if (state.put_day === day && state.puts >= spacePuts)
    return refusal(429, "space_puts", { max: spacePuts, ...which }, later);
  const files = open ? OPEN.files : LIMITS.files;
  if (!state.known && state.files >= files) return refusal(507, "too_many_files", { max: files, ...which });
  const growth = Math.max(0, input.size - (state.booked ?? 0));
  const lone = state.devices < 2;
  const cap = lone ? LIMITS.loneBytes : open ? OPEN.spaceBytes : LIMITS.spaceBytes;
  if (growth > 0 && state.bytes + growth > cap) return refusal(507, "space_full", { lone, max: cap, ...which });
  if (growth > 0 && state.relay_bytes + growth > LIMITS.relayBytes)
    return refusal(503, "relay_storage_full", { scope: "writes" });
  return refusal(409, "busy");
}
