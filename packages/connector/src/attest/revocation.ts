/**
 * Google's attestation status list (https://android.googleapis.com/attestation/status): `{entries: {<serial as lowercase hex>:
 * {status: "REVOKED" | "SUSPENDED", …}}}`, 184,795 bytes and 1,810 entries on 04.12.2026, `cache-control: public, max-age=86400`.
 * The Worker's own cron fetches it conditionally and keeps only the serials, one per line (`compactStatus`, 47 KB then); a request
 * never fetches it, and reads the kept list once per isolate (`StatusSource`). How old the list may be is decided here, the same
 * for the gate and the alert: staleness counts from the last successful check (a 304 or an accepted list), not from the list's
 * last change, so a list Google doesn't change keeps the kind on.
 */
/** A serial as hex in either case, leading zeros allowed: kept as `serialHex` writes it, so no entry is dropped for its spelling. */
const SERIAL = /^[0-9a-f]{1,128}$/i;
const canonicalSerial = (serial: string) => serial.toLowerCase().replace(/^0+/, "") || "0";
const DAY_MS = 86_400_000;

/** A list with fewer entries is more likely a broken answer than an amnesty: the cron keeps the last good one. */
export const MIN_STATUS_ENTRIES = 100;
/** Past this without a successful check, `attest_status_stale` is mailed. */
export const STATUS_ALERT_MS = 3 * DAY_MS;
/** Past this, `android-key` is off at both gates, and the app falls back to the next kind. */
export const STATUS_OFF_MS = 14 * DAY_MS;

/** The kept list as a request reads it: the revoked serials and when the list was last checked successfully. */
export interface Status {
  revoked: { has(serial: string): boolean };
  checkedAt: number;
}

/** Where the kept list comes from (the Worker's D1 row); null before the first successful check. */
export interface StatusSource {
  current(now: number): Promise<Status | null>;
}

/** Whether `status` is fresh enough at `now` for the kind to be on. */
export const statusUsable = (status: Status | null, now: number): status is Status =>
  status !== null && now - status.checkedAt <= STATUS_OFF_MS;

/** The serials of every entry, sorted, one per line; null for a body that isn't the list or is too short to be it. */
export function compactStatus(json: string): string | null {
  let entries: unknown;
  try {
    entries = (JSON.parse(json) as { entries?: unknown } | null)?.entries;
  } catch {
    return null;
  }
  if (Array.isArray(entries)) return null;
  const serials = new Set<string>();
  // `Object()` makes null, a number or a string an object with no entries that pass.
  for (const [serial, entry] of Object.entries(Object(entries) as object)) {
    const status = (entry as { status?: unknown } | null)?.status;
    // Both refuse: SUSPENDED is Google's "don't trust this key for now".
    if (SERIAL.test(serial) && (status === "REVOKED" || status === "SUSPENDED")) serials.add(canonicalSerial(serial));
  }
  return serials.size < MIN_STATUS_ENTRIES ? null : [...serials].sort().join("\n");
}

/**
 * The kept text as a set, searched in place: a cold isolate's first gate request reads it and builds neither 1,810 strings nor a
 * `Set`; a lookup scans 47 KB, a few microseconds. Serials hold no line break, so a whole line matches only itself.
 */
export function revokedSet(compact: string): { has(serial: string): boolean } {
  const text = `\n${compact}\n`;
  return { has: (serial) => text.includes(`\n${serial}\n`) };
}
