/**
 * A cron's D1 queries (docs/relay.md › Retention, docs/connector.md › Deletion): Workers Free refuses an invocation's 51st D1
 * query, and the connector's janitor, its health check, the alert mail's gate and the sync relay's janitor, sweep, counters and
 * findings share those 50. Through the production Worker on Miniflare's D1 and R2, both databases counted (every statement of a
 * batch as one query, stricter than Cloudflare, which counts a batch as one), in the worst world of each run: every alert kind a run
 * can find at once, the relay's janitor at the most its budget lets it make with the sweep after it (`MOST_WORK`),
 * a sweep of three full pages, and an isolate left from the day before, `android-key` on with its status list never checked.
 * The third trigger, Google's status list for `android-key`, runs alone in its invocation: one read and at most one write. The
 * figures are pinned, so a change that adds a query is seen here and weighed against the tally in the docs.
 */
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { LINKS_PER_DAY, MAX_LINKS } from "@studium-autopilot/connector";
import { BUDGETS, metered as relayMetered } from "@studium-autopilot/relay/server";
import type { SendEmail } from "./alertMail";
import { RELAY_FINDINGS_MS, STATUS_CRON, type Env } from "./app";
import { FREE_LIMITS } from "./healthRules";
import { base64url, PEPPER, testDatabase } from "./testing";
import { analyticsAnswer, stubAnalytics } from "./testingAnalytics";
import { metered } from "./testingAttacks";
import { relayStorage } from "./testingRelay";
import { STATUS_URL } from "./attestStatus";
import type * as Timeout from "./timeout";
import production from "./worker";

// The health check waits for the relay's findings at most `RELAY_FINDINGS_MS` of real time. On a busy PC the evening before's run
// passed it, and its findings, no longer awaited, read and raised the brake while the next world was being written. Here that wait
// has no end, so each run's work is whole when its `waitUntil` promises are: the counts hold at any speed. Every other wait (the
// alert mail's send) keeps its own.
vi.mock("./timeout", async (importOriginal) => {
  const original = await importOriginal<typeof Timeout>();
  return { ...original, withTimeout: <T>(promise: Promise<T>, ms: number) => (ms === RELAY_FINDINGS_MS ? promise : original.withTimeout(promise, ms)) };
});

/** Workers Free's D1 queries per invocation. */
const INVOCATION_QUERIES = 50;
const DAILY = "17 3 * * *";
const HOURLY = "47 * * * *";
const DAY_MS = 86_400_000;
const MINUTE = 60_000;
/** Objects the sweep finds, each a version a file row holds (so they stay): three of R2's 1,000-key pages. */
const OBJECTS = 2_500;

let connector: Awaited<ReturnType<typeof testDatabase>>;
let relay: Awaited<ReturnType<typeof relayStorage>>;
beforeAll(async () => {
  [connector, relay] = await Promise.all([testDatabase(), relayStorage()]);
  await relay.db
    .prepare(
      `WITH RECURSIVE n(i) AS (SELECT 0 UNION ALL SELECT i + 1 FROM n WHERE i < ?1 - 1)
       INSERT INTO relay_file (space, path, version, size, name, booked) SELECT 'space', printf('kept%05d', i), 1, 0, 'x', 0 FROM n`,
    )
    .bind(OBJECTS)
    .run();
  await relay.seed(Array.from({ length: OBJECTS }, (_, i) => `space/kept${String(i).padStart(5, "0")}/1`));
}, 120_000);
afterAll(() => Promise.all([connector?.dispose(), relay?.mf.dispose()]));

/** The objects R2 holds, page by page: the sweep must have kept every one a file row holds. */
async function storedObjects(): Promise<number> {
  let count = 0;
  let cursor: string | undefined;
  do {
    const page = await relay.r2.list(cursor === undefined ? {} : { cursor });
    count += page.objects.length;
    cursor = page.truncated ? page.cursor : undefined;
  } while (cursor !== undefined);
  return count;
}
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

/** 03:17 UTC of a Monday at least two days ahead: Berlin's Monday too (the weekly mail), and every object R2 holds is old. */
function monday(): number {
  let day = Math.floor(Date.now() / DAY_MS) + 2;
  while (new Date(day * DAY_MS).getUTCDay() !== 1) day++;
  return day * DAY_MS + (3 * 60 + 17) * MINUTE;
}
const isoDay = (ms: number) => new Date(ms).toISOString().slice(0, 10);

/** What the relay's janitor finds: abandoned claims, and whether a space's last device was unseen for 90 days. An expired join too. */
interface JanitorWork {
  abandoned: number;
  lastUnseen: boolean;
}
/**
 * The expired joins cleared, two releases, then a space's last device unseen for 90 days, removed with its space, then the lone
 * spaces' select: 19 of the janitor's 21 statements, every path of its budget counted (a step starts only with 8 left), and the
 * sweep still runs after it. Every run.
 */
const MOST_WORK: JanitorWork = { abandoned: 2, lastUnseen: true };

/**
 * Every alert the run can find at once: the connector full and its day's links used up, the invite unset, the count drifted (hourly:
 * the daily janitor recounts it first); the relay at half its budgets and creations with the brake at step 1; the version's `ready`
 * and the `weekly`. The janitor's work as `work` says; the other space's devices seen today; the sweep's pass due.
 */
async function worstWorld(now: number, work: JanitorWork): Promise<void> {
  await connector.db.prepare("DELETE FROM alert_mail").run();
  await connector.db.prepare("DELETE FROM links").run();
  await connector.db
    .prepare(
      `WITH RECURSIVE n(i) AS (SELECT 0 UNION ALL SELECT i + 1 FROM n WHERE i < ?1 - 1)
       INSERT INTO links (id, credential_hash, created_at, paired_at, seen_at) SELECT printf('link%05d', i), 'h', ?2, ?2, ?2 FROM n`,
    )
    .bind(MAX_LINKS, now)
    .run();
  await connector.db.prepare("UPDATE totals SET links = ?1, link_day = ?2, links_today = ?3").bind(MAX_LINKS + 1, Math.floor(now / DAY_MS), LINKS_PER_DAY).run();

  const day = isoDay(now);
  await relay.db.prepare("DELETE FROM relay_file WHERE pending_seq IS NOT NULL").run();
  await relay.db.prepare("DELETE FROM relay_device").run();
  await relay.db.prepare("DELETE FROM relay_space").run();
  await relay.db.prepare("DELETE FROM relay_day").run();
  // Its join ran out 20 minutes ago: the janitor clears it.
  await relay.db
    .prepare("INSERT INTO relay_space (id, class, created_day, lone_day, devices, join_lookup, join_blob, join_until) VALUES ('space', 'invite', ?1, ?1, 2, 'lookup', 'blob', ?2)")
    .bind(day, now - 20 * MINUTE)
    .run();
  for (const slot of ["a", "b"]) await relay.db.prepare("INSERT INTO relay_device (space, slot, token_hash, seen_day) VALUES ('space', ?1, 'h', ?2)").bind(slot, day).run();
  for (let i = 1; i <= work.abandoned; i++) {
    await relay.db.prepare("INSERT INTO relay_file (space, path, booked, pending_seq, pending_size, pending_until) VALUES ('space', ?1, 10, 1, 10, ?2)").bind(`abandoned${i}`, now - 11 * MINUTE).run();
  }
  if (work.lastUnseen) {
    // Its other device was switched off 3 days ago: alone, but not yet for 7 days, so the unseen rule takes it.
    await relay.db.prepare("INSERT INTO relay_space (id, class, created_day, lone_day, devices) VALUES ('quiet', 'invite', ?1, ?2, 1)").bind(isoDay(now - 200 * DAY_MS), isoDay(now - 3 * DAY_MS)).run();
    await relay.db.prepare("INSERT INTO relay_device (space, slot, token_hash, seen_day) VALUES ('quiet', 'a', 'h', ?1)").bind(isoDay(now - 91 * DAY_MS)).run();
  }
  await relay.db
    .prepare("INSERT INTO relay_day (day, requests, rows_read, rows_written, creations) VALUES (?1, ?2, ?3, ?4, ?5)")
    .bind(day, BUDGETS.requests / 2, BUDGETS.rowsRead / 2, BUDGETS.rowsWritten / 2, BUDGETS.creations / 2)
    .run();
  await relay.db.prepare("UPDATE relay_brake SET step = 1, until = ?1, reasons = 'test'").bind(now + DAY_MS).run();
  await relay.db.prepare("UPDATE relay_totals SET sweep_cursor = NULL, sweep_started = NULL").run();
  // Never checked: `attest_status_stale` with the rest.
  await connector.db.prepare("DELETE FROM attest_status").run();
}

interface Counted {
  connector: number;
  gate: number;
  relay: number;
  kinds: string[];
  /** The Worker's `relay_cron: failed` lines, both runs': a count is only worth pinning when the relay's part ran whole. */
  failed: string[];
}

/**
 * One isolate of the Worker: a cron the evening before (so its relay carries yesterday's day into the measured run), then the
 * worst world, then the measured cron at `at`, its `waitUntil` work included.
 */
async function measure(cron: string, at: number, janitorWork: JanitorWork): Promise<Counted> {
  const db = metered(connector.db);
  const relayDb = relayMetered(relay.db);
  const sent: string[] = [];
  const binding: SendEmail = { send: async (message) => void sent.push(message.text) };
  const env = {
    DB: db.db,
    TEXT: connector.texts,
    RELAY: relayDb.db,
    SYNC: relay.r2,
    PEPPER: base64url(PEPPER),
    ALERT_MAIL: binding,
    ALERT_TO: "alerts@example.com",
    SYNC_RELAY: "on",
    CF_VERSION_METADATA: { id: `version-${cron}` },
    CF_ANALYTICS_TOKEN: "test-analytics-token-not-a-secret-00000",
    CF_ACCOUNT_ID: "0123456789abcdef0123456789abcdef",
    ANDROID_KEY_APP: `io.github.pdotwalt.studiumautopilot:${"5a".repeat(32)}`,
  } as unknown as Env;
  const work: Promise<unknown>[] = [];
  const context = { waitUntil: (promise: Promise<unknown>) => void work.push(promise) };
  const lines: string[] = [];
  vi.spyOn(console, "log").mockImplementation((line: unknown) => void lines.push(String(line)));
  const run = async (which: string) => {
    await production.scheduled({ cron: which }, env, context);
    while (work.length > 0) await Promise.allSettled(work.splice(0));
  };
  // 85 % of the shared requests: the hourly check raises the brake to step 2 and mails `free_half`.
  stubAnalytics(() => ({ status: 200, body: analyticsAnswer({ ...FREE_LIMITS, requests: 0.86 * FREE_LIMITS.requests, d1RowsRead: 0, d1RowsWritten: 0, d1Bytes: 0, d1DatabaseBytes: 0, r2Bytes: 0, r2ClassA: 0, r2ClassB: 0 }) }));
  vi.useFakeTimers({ toFake: ["Date"], now: at - 4 * 3_600_000 });
  await run(HOURLY);
  await worstWorld(at, janitorWork);
  vi.setSystemTime(at);
  const before = { runs: runsOf(db), gate: gateOf(db), relay: relayDb.usage.statements };
  sent.length = 0;
  await run(cron);
  const kinds = sent.flatMap((text) => [...text.matchAll(/^(?:ALERT|WARNING|NOTICE) ([a-z0-9_]+)$/gm)].map((match) => match[1] as string));
  const failed = lines.filter((line) => line.includes('"relay_cron":"failed"'));
  return { connector: runsOf(db) - before.runs, gate: gateOf(db) - before.gate, relay: relayDb.usage.statements - before.relay, kinds: kinds.sort(), failed };
}

type Meter = ReturnType<typeof metered>;
const runsOf = (meter: Meter) => [...meter.statements.values()].reduce((sum, count) => sum + count.runs, 0);
const gateOf = (meter: Meter) => [...meter.statements.entries()].filter(([sql]) => sql.includes("alert_mail")).reduce((sum, [, count]) => sum + count.runs, 0);

describe("a cron's D1 queries", () => {
  beforeEach(() => void vi.useRealTimers());

  it("the daily run stays within Workers Free's 50 with every alert at once and the relay's janitor and sweep at work", async () => {
    const counted = await measure(DAILY, monday(), MOST_WORK);
    expect(counted.failed).toEqual([]);
    expect(counted.kinds).toEqual(["attest_status_stale", "connector_full", "invite_unset", "links_today", "ready", "relay_budget_half", "relay_creations_day", "relay_new_paused", "weekly"]);
    // The connector: its janitor 13 (stale links, the sweep's batch of 10, decks, plan changes), the check's reads 2 (the totals and
    // android-key's status list), the gate 2.
    expect(counted.gate).toBe(2);
    expect(counted.connector).toBe(17);
    // The relay, 30: yesterday's batch 1 and the brake 1; the janitor 19 of its 21 (the expired joins 1, its select, 2 releases of 4,
    // the unseen select, the last device's removal 2 and its space's 5 (its files' select and a batch of 4), the lone select, which
    // finds the open spaces due as well); the sweep 5 (its state, a read per page of 3, its cursor); old day rows 1; the flush 1; the
    // findings' flush and brake read 2.
    expect(counted.relay).toBe(30);
    expect(await storedObjects()).toBe(OBJECTS);
    expect(counted.connector + counted.relay).toBeLessThanOrEqual(INVOCATION_QUERIES);
  }, 120_000);

  it("the hourly run stays within them too, with the analytics raising the brake", async () => {
    const counted = await measure(HOURLY, monday() - 3 * 3_600_000, MOST_WORK);
    expect(counted.failed).toEqual([]);
    expect(counted.kinds).toEqual(["attest_status_stale", "connector_full", "free_half", "invite_unset", "links_count_drift", "links_today", "ready", "relay_budget_half", "relay_creations_day", "relay_writes_paused", "weekly"]);
    // The connector: its batch of 4, the check's reads 2 (the totals and android-key's status list), the gate 2.
    expect(counted.gate).toBe(2);
    expect(counted.connector).toBe(8);
    // The relay, 30: as daily without the day rows' delete, and the brake raised 1.
    expect(counted.relay).toBe(30);
    expect(await storedObjects()).toBe(OBJECTS);
    expect(counted.connector + counted.relay).toBeLessThanOrEqual(INVOCATION_QUERIES);
  }, 120_000);

  it("the status list's own run makes one read and at most one write, and touches nothing else", async () => {
    for (const answer of [{ status: 200, body: JSON.stringify({ entries: Object.fromEntries(Array.from({ length: 1_810 }, (_, i) => [(0x1000 + i).toString(16), { status: "REVOKED" }])) }) }, { status: 304 }, { status: 503 }]) {
      const db = metered(connector.db);
      const relayDb = relayMetered(relay.db);
      vi.stubGlobal("fetch", async (input: string) =>
        input === STATUS_URL ? new Response(answer.status === 304 ? null : (answer.body ?? ""), { status: answer.status, headers: { "last-modified": "Wed, 02 Dec 2026 19:48:00 GMT" } }) : new Response("[]", { status: 503 }),
      );
      const env = { DB: db.db, RELAY: relayDb.db, SYNC: relay.r2, PEPPER: base64url(PEPPER), SYNC_RELAY: "on", ANDROID_KEY_APP: `io.github.pdotwalt.studiumautopilot:${"5a".repeat(32)}` } as unknown as Env;
      const work: Promise<unknown>[] = [];
      await production.scheduled({ cron: STATUS_CRON }, env, { waitUntil: (promise) => void work.push(promise) });
      while (work.length > 0) await Promise.allSettled(work.splice(0));
      expect([runsOf(db), db.totals.written <= 1, relayDb.usage.statements], String(answer.status)).toEqual([answer.status === 503 ? 1 : 2, true, 0]);
      expect([...db.statements.keys()].every((sql) => sql.includes("attest_status")), String(answer.status)).toBe(true);
    }
  });
});
