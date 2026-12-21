/**
 * Google's attestation status list for the `android-key` gate (docs/connector.md › Android key): its own cron trigger
 * (`STATUS_CRON`) asks Google for it with If-Modified-Since and keeps the serials in one D1 row (`attest_status`, migration 0007);
 * a request reads that row once per isolate an hour and never asks Google. Parsing the 185 KB list costs 4 to 9 ms of CPU cold, so
 * it never shares an invocation with the janitor, the sweep or the health check: the cron does only this. A 304 parses nothing
 * and writes only `fetched_at`; a list refused by `compactStatus` (under 100 entries, not the list) leaves the row as it was, so
 * the last good list stays and its age keeps counting. On a run that didn't parse the list, the cron also reads Google's root
 * file and mails `attest_roots_changed` when its keys aren't the pinned ones; it never trusts a new root.
 */
import {
  compactStatus,
  revokedSet,
  rootsDiffer,
  statusUsable,
  type Platform,
  type Status,
  type StatusSource,
} from "@studium-autopilot/connector";
import type { D1Database } from "./d1Store";
import type { Finding } from "./healthRules";
import { readCapped } from "./outbound";
import { withTimeout } from "./timeout";

export const STATUS_URL = "https://android.googleapis.com/attestation/status";
export const ROOT_URL = "https://android.googleapis.com/attestation/root";
/** Ten times today's list; D1 keeps a row up to 2 MB, and the kept serials are a quarter of the JSON. */
const STATUS_MAX_BYTES = 2_000_000;
const ROOT_MAX_BYTES = 65_536;
const TIMEOUT_MS = 10_000;
/** How long an isolate keeps a usable list it read: the list changes every few days, and a request should rarely ask D1. */
export const STATUS_HELD_MS = 3_600_000;
/** How long it keeps a missing or stale one: the cron's next success turns the kind on within minutes, not an hour. */
export const STATUS_RETRY_MS = 300_000;

const READ = "SELECT serials, fetched_at FROM attest_status";
/**
 * How long a request waits for the row, and how long a read still running is shared. workerd cancels a request's work when its
 * client goes, so a shared read can stay unsettled for good: past this, each request stops waiting (the kind is off for it) and
 * the next one reads again, instead of every gate request of the isolate hanging on it.
 */
export const STATUS_READ_MS = 5_000;

/**
 * The row as a request reads it: once per isolate an hour while it is usable (one D1 query, one row), the same answer for every
 * request meanwhile, read again sooner while it isn't, and by the next request after D1 refused or `STATUS_READ_MS` passed
 * without an answer. A request waits for it at most `STATUS_READ_MS`, on a timer of its own, and then reads no list.
 */
export function d1StatusSource(db: D1Database): StatusSource {
  let held: { until: number; status: Promise<Status | null> } | null = null;
  return {
    current(now) {
      if (held === null || now >= held.until) {
        // Requests that come while the read runs share it, until it has run `STATUS_READ_MS`.
        const entry: { until: number; status: Promise<Status | null> } = {
          until: now + STATUS_READ_MS,
          status: Promise.resolve(null),
        };
        entry.status = db
          .prepare(READ)
          .first<{ serials: string; fetched_at: number }>()
          .then(
            (row) => {
              const status = row ? { revoked: revokedSet(row.serials), checkedAt: row.fetched_at } : null;
              entry.until = now + (statusUsable(status, now) ? STATUS_HELD_MS : STATUS_RETRY_MS);
              return status;
            },
            () => ((entry.until = now), null),
          );
        held = entry;
      }
      return withTimeout(held.status, STATUS_READ_MS).catch(() => null);
    },
  };
}

/** When the list was last checked successfully, for the health check; null when it never was. Throws when D1 refuses. */
export async function statusCheckedAt(db: D1Database): Promise<number | null> {
  const row = await db.prepare("SELECT fetched_at FROM attest_status").first<{ fetched_at: number }>();
  return row?.fetched_at ?? null;
}

export interface StatusDeps {
  db: D1Database;
  fetch: (input: string, init: RequestInit) => Promise<Response>;
  platform: Platform;
  now: number;
  log(entry: Record<string, unknown>): void;
  alert(finding: Finding): void;
}

/** A GET of one of Google's files: its body up to `max` on a 200, else null; the status for the log. */
async function get(deps: StatusDeps, url: string, max: number, since: string | null = null) {
  const response = await deps.fetch(url, {
    redirect: "manual",
    headers: since ? { "if-modified-since": since } : {},
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  const bytes = response.status === 200 ? await readCapped(response, max) : (await response.body?.cancel(), null);
  return {
    status: response.status,
    text: bytes && new TextDecoder().decode(bytes),
    modified: response.headers.get("last-modified"),
  };
}

/** `unchanged` (a 304), `stored`, `refused` (a 200 that isn't the list) or `failed`. */
async function fetchStatus(deps: StatusDeps): Promise<string> {
  const { db, now } = deps;
  const row = await db.prepare("SELECT last_modified FROM attest_status").first<{ last_modified: string | null }>();
  const answer = await get(deps, STATUS_URL, STATUS_MAX_BYTES, row?.last_modified);
  if (answer.status === 304 && row) {
    await db.prepare("UPDATE attest_status SET fetched_at = ?1").bind(now).run();
    return "unchanged";
  }
  if (answer.status !== 200) return "failed";
  const serials = answer.text && compactStatus(answer.text);
  if (!serials) return "refused";
  await db
    .prepare(
      "INSERT INTO attest_status VALUES (1, ?1, ?2, ?3) ON CONFLICT (id) DO UPDATE SET serials = ?1, last_modified = ?2, fetched_at = ?3",
    )
    .bind(serials, answer.modified, now)
    .run();
  return "stored";
}

/** The status cron's whole work, logged; never rejects. */
export async function runStatusCron(deps: StatusDeps): Promise<void> {
  const list = await fetchStatus(deps).catch(() => "failed");
  // A run that parsed the list leaves its CPU to that: the roots wait for the next run.
  if (list === "stored" || list === "refused") return deps.log({ attest_status: list });
  const roots = await get(deps, ROOT_URL, ROOT_MAX_BYTES).then(
    (answer) => (answer.text ? rootsDiffer(deps.platform, answer.text) : null),
    () => null,
  );
  if (roots) deps.alert({ name: "attest_roots_changed" });
  deps.log({ attest_status: list, attest_roots: roots ? "changed" : roots === false ? "pinned" : "unreadable" });
}
