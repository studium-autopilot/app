/**
 * A device's state file: every synced row the device knows, with its stamp, rewritten whole after a
 * change. Any one file is a complete copy for a new device. Another device's file is untrusted input: a row that isn't one is
 * skipped and counted, never guessed at.
 *
 * `{"v":1,"device":"d…","rows":[[kind, key, t, device, deleted, value, origin, effectiveAt], …]}`, the value as JSON; the last two
 * only where a row has them (`canonicalRow`): who wrote the value and when it counts from. A later format that older apps can
 * still read keeps `v` 1 and only adds; one they can't read raises it.
 *
 * `"relay":[…]`, rows of the same form, only in the file that goes through our relay, end to end encrypted: what may hold health
 * data, which Apple forbids in iCloud (App Review 5.1.3 ii). A list of its own, because an app before it passes every row it knows
 * on to each of its backends, iCloud too, but leaves a part of the file it doesn't know alone.
 */
import { MAX_EVENT_TIME } from "../learning/events";
import { canonicalRow, type SyncRow } from "./rows";

export const STATE_FILE = "state.json";
const STATE_FILE_VERSION = 1;

const DEVICE = /^[A-Za-z0-9_-]{1,64}$/;
const MAX_KIND = 64;
const MAX_KEY = 512;
const MAX_ORIGIN = 32;

export const isDeviceId = (value: unknown): value is string => typeof value === "string" && DEVICE.test(value);

export type DecodedStateFile =
  | { kind: "ok"; device: string; rows: SyncRow[]; relayRows: SyncRow[]; skipped: number }
  /** Not a state file (damaged, cut off, another format). */
  | { kind: "unreadable" }
  /** Written by an app that changed the format; only a newer app reads it. */
  | { kind: "newer"; version: number };

/**
 * The file's text. A row whose value isn't JSON (a damaged database row) would make the whole file unreadable for every other
 * device, so it stays out and is counted.
 */
export function encodeStateFile(
  device: string,
  rows: Iterable<SyncRow>,
  relayRows: Iterable<SyncRow> = [],
): { text: string; skipped: number } {
  const own = tuplesOf(rows);
  const relay = tuplesOf(relayRows);
  const list = (tuples: readonly string[]) => `[\n${tuples.join(",\n")}\n]`;
  const extra = relay.tuples.length > 0 ? `,"relay":${list(relay.tuples)}` : "";
  const text = `{"v":${STATE_FILE_VERSION},"device":${JSON.stringify(device)},"rows":${list(own.tuples)}${extra}}\n`;
  return { text, skipped: own.skipped + relay.skipped };
}

function tuplesOf(rows: Iterable<SyncRow>): { tuples: string[]; skipped: number } {
  const tuples: string[] = [];
  let skipped = 0;
  for (const row of rows) {
    const value = jsonText(row.value);
    if (value === null) {
      skipped++;
      continue;
    }
    const { origin, effectiveAt } = canonicalRow(row);
    const written =
      origin !== undefined || effectiveAt !== undefined
        ? `,${JSON.stringify(origin ?? "student")},${effectiveAt ?? row.t}`
        : "";
    tuples.push(
      `[${JSON.stringify(row.kind)},${JSON.stringify(row.key)},${row.t},${JSON.stringify(row.device)},${row.deleted ? 1 : 0},${value}${written}]`,
    );
  }
  return { tuples, skipped };
}

/** The value as the reading side will see it (`JSON.stringify` of the parsed value), or null when it isn't JSON. */
function jsonText(value: string): string | null {
  try {
    const parsed: unknown = JSON.parse(value);
    return parsed === undefined ? null : JSON.stringify(parsed);
  } catch {
    return null;
  }
}

export function decodeStateFile(text: string): DecodedStateFile {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return { kind: "unreadable" };
  }
  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) return { kind: "unreadable" };
  const file = parsed as Record<string, unknown>;
  if (typeof file.v !== "number" || !Number.isSafeInteger(file.v) || file.v < 1) return { kind: "unreadable" };
  if (file.v > STATE_FILE_VERSION) return { kind: "newer", version: file.v };
  if (!isDeviceId(file.device) || !Array.isArray(file.rows)) return { kind: "unreadable" };
  const own = rowsOf(file.rows);
  const relay = rowsOf(Array.isArray(file.relay) ? file.relay : []);
  return {
    kind: "ok",
    device: file.device,
    rows: own.rows,
    relayRows: relay.rows,
    skipped: own.skipped + relay.skipped,
  };
}

function rowsOf(tuples: readonly unknown[]): { rows: SyncRow[]; skipped: number } {
  const rows = tuples.map(rowOf);
  const read = rows.filter((row) => row !== null);
  return { rows: read, skipped: rows.length - read.length };
}

/** A row's time: never past `MAX_EVENT_TIME`, or a row from a wrong clock would win every merge until then. */
const isTime = (value: unknown): value is number =>
  typeof value === "number" && Number.isSafeInteger(value) && value >= 0 && value <= MAX_EVENT_TIME;

function rowOf(tuple: unknown): SyncRow | null {
  if (!Array.isArray(tuple) || tuple.length < 6) return null;
  const [kind, key, t, device, deleted, value, origin = "student", from = t] = tuple as unknown[];
  if (typeof kind !== "string" || kind.length === 0 || kind.length > MAX_KIND) return null;
  if (typeof key !== "string" || key.length > MAX_KEY) return null;
  if (!isTime(t) || !isTime(from)) return null;
  if (typeof origin !== "string" || origin.length === 0 || origin.length > MAX_ORIGIN) return null;
  if (!isDeviceId(device) || (deleted !== 0 && deleted !== 1) || value === undefined) return null;
  return canonicalRow({
    kind,
    key,
    t,
    device,
    deleted: deleted === 1,
    value: JSON.stringify(value),
    origin,
    effectiveAt: from,
  });
}
