/**
 * Google's attestation status list for `android-key`, through the production Worker's crons (`attestStatus.ts`): the third trigger
 * asks for the list with If-Modified-Since and does nothing else; a 304 parses nothing and writes only `fetched_at`; a list under
 * 100 entries is refused and the last list kept, its `fetched_at` left; the root file is read on runs that didn't parse the list.
 * The list's age counts from the last successful check, so 13 days of 304s keep the kind on and mail nothing, while 3 days without
 * one mail `attest_status_stale` once that UTC day, and 14 days turn the kind off at both gates (`androidKeyGate.test.ts`). Google
 * is a stub here: Miniflare's D1, every fetch answered by the test, the clock moved by the test.
 */
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { MIN_STATUS_ENTRIES } from "../../../packages/connector/src/attest/revocation";
import rootsText from "../../../packages/connector/src/attest/fixtures/android/roots.json?raw";
import type { SendEmail } from "./alertMail";
import { createWorker, DAILY_CRON, STATUS_CRON, type Env, type Sources } from "./app";
import { ROOT_URL, STATUS_URL } from "./attestStatus";
import type { D1Database } from "./d1Store";
import { base64url, PEPPER, testDatabase } from "./testing";
import { metered } from "./testingAttacks";

const NO_SOURCES = { central: { load: async () => ({ kind: "unavailable" }) }, mensa: { plan: async () => ({ kind: "unavailable" }) } } as unknown as Sources;
const worker = createWorker(() => NO_SOURCES);
const HOURLY = "47 * * * *";
const HOUR_MS = 3_600_000;
const DAY_MS = 24 * HOUR_MS;
const SWITCH = `io.github.pdotwalt.studiumautopilot:${"5a".repeat(32)}`;
/** Google's Last-Modified, 20 days before the runs: a list Google didn't change for weeks. */
const LAST_MODIFIED = "Wed, 02 Dec 2026 19:48:00 GMT";

/** Google's list of `count` revoked serials, its JSON as Google writes it. */
const listOf = (count: number) => JSON.stringify({ entries: Object.fromEntries(Array.from({ length: count }, (_, i) => [(0x1000 + i).toString(16), { status: "REVOKED", reason: "KEY_COMPROMISE" }])) });
const LIST = listOf(1_810);

let db: D1Database;
let dispose: () => Promise<void>;
beforeAll(async () => ({ db, dispose } = await testDatabase()));
afterAll(() => dispose());
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

type Answer = { status: number; body?: string; lastModified?: string };
/** Google as the test answers it, every request recorded with its If-Modified-Since. */
function google(status: () => Answer, root: () => Answer = () => ({ status: 200, body: rootsText })) {
  const asked: { url: string; since: string | null }[] = [];
  vi.stubGlobal("fetch", async (input: string, init: RequestInit) => {
    asked.push({ url: input, since: new Headers(init.headers).get("if-modified-since") });
    const answer = input === STATUS_URL ? status() : input === ROOT_URL ? root() : { status: 599 };
    return new Response(answer.status === 304 ? null : (answer.body ?? ""), { status: answer.status, headers: answer.lastModified ? { "last-modified": answer.lastModified } : {} });
  });
  return asked;
}

const sent: string[] = [];
const binding: SendEmail = { send: async (message) => void sent.push(message.text) };
const envOf = (database: D1Database = db): Env => ({ DB: database, PEPPER: base64url(PEPPER), ANDROID_KEY_APP: SWITCH, ALERT_MAIL: binding, ALERT_TO: "alerts@example.com" }) as Env;
const kindsMailed = () => sent.flatMap((text) => [...text.matchAll(/^(?:ALERT|WARNING|NOTICE) ([a-z0-9_]+)$/gm)].map((match) => match[1] ?? ""));

async function run(cron: string, env: Env = envOf()): Promise<string[]> {
  const work: Promise<unknown>[] = [];
  const lines: string[] = [];
  const spy = vi.spyOn(console, "log").mockImplementation((line: unknown) => void lines.push(String(line)));
  try {
    await worker.scheduled({ cron }, env, { waitUntil: (promise) => void work.push(promise) });
    while (work.length > 0) await Promise.allSettled(work.splice(0));
  } finally {
    spy.mockRestore();
  }
  return lines;
}
const row = () => db.prepare("SELECT serials, last_modified, fetched_at FROM attest_status WHERE id = 1").first<{ serials: string; last_modified: string | null; fetched_at: number }>();
const reset = async () => {
  await db.prepare("DELETE FROM attest_status").run();
  await db.prepare("DELETE FROM alert_mail").run();
  sent.length = 0;
};

describe("the status cron", () => {
  it("stores Google's list on a 200, and on a 304 parses nothing and writes only fetched_at; one read and one write a run", async () => {
    await reset();
    const at = Date.UTC(2026, 11, 22, 0, 29);
    vi.useFakeTimers({ toFake: ["Date"], now: at });
    const meter = metered(db);
    const asked = google(() => ({ status: 200, body: LIST, lastModified: LAST_MODIFIED }));
    expect((await run(STATUS_CRON, envOf(meter.db))).map((line) => JSON.parse(line))).toEqual([{ attest_status: "stored" }]);
    // The run that parsed the list leaves the root file to the next.
    expect(asked).toEqual([{ url: STATUS_URL, since: null }]);
    const stored = await row();
    expect([stored?.serials.split("\n").length, stored?.last_modified, stored?.fetched_at]).toEqual([1_810, LAST_MODIFIED, at]);
    expect(meter.totals).toMatchObject({ written: 1 });
    expect([...meter.statements.values()].reduce((sum, count) => sum + count.runs, 0)).toBe(2);

    const later = at + 6 * HOUR_MS;
    vi.setSystemTime(later);
    const unchanged = metered(db);
    const notModified = google(() => ({ status: 304 }));
    const parse = vi.spyOn(JSON, "parse");
    expect((await run(STATUS_CRON, envOf(unchanged.db))).map((line) => JSON.parse(line))).toEqual([{ attest_status: "unchanged", attest_roots: "pinned" }]);
    // Asked with the list's Last-Modified; the only JSON read is the root file's (and the test's own log lines).
    expect(notModified).toEqual([{ url: STATUS_URL, since: LAST_MODIFIED }, { url: ROOT_URL, since: null }]);
    expect(parse.mock.calls.filter(([text]) => typeof text === "string" && text.includes("entries"))).toEqual([]);
    expect(await row()).toEqual({ ...stored, fetched_at: later });
    expect([...unchanged.statements.keys()]).toEqual(["SELECT last_modified FROM attest_status", "UPDATE attest_status SET fetched_at = ?1"]);
    expect(unchanged.totals.written).toBe(1);
  });

  it("refuses a list under 100 entries, or one past its size, keeping the last list and its fetched_at; a failure writes nothing", async () => {
    await reset();
    const at = Date.UTC(2026, 11, 22, 6, 29);
    vi.useFakeTimers({ toFake: ["Date"], now: at });
    google(() => ({ status: 200, body: LIST, lastModified: LAST_MODIFIED }));
    await run(STATUS_CRON);
    const kept = await row();
    for (const [answer, logged] of [
      [{ status: 200, body: listOf(MIN_STATUS_ENTRIES - 1), lastModified: "Thu, 24 Dec 2026 00:00:00 GMT" }, { attest_status: "refused" }],
      [{ status: 200, body: "<html>maintenance</html>" }, { attest_status: "refused" }],
      [{ status: 200, body: " ".repeat(2_000_001) }, { attest_status: "refused" }],
      [{ status: 503 }, { attest_status: "failed", attest_roots: "pinned" }],
    ] as const) {
      vi.setSystemTime(Date.now() + 6 * HOUR_MS);
      const meter = metered(db);
      google(() => answer);
      expect((await run(STATUS_CRON, envOf(meter.db))).map((line) => JSON.parse(line))).toEqual([logged]);
      expect(meter.totals.written).toBe(0);
      expect(await row()).toEqual(kept);
    }
  });

  it("mails attest_roots_changed when Google's root file names another key, and runs nothing else of the crons", async () => {
    await reset();
    vi.useFakeTimers({ toFake: ["Date"], now: Date.UTC(2026, 11, 22, 12, 29) });
    const roots = JSON.parse(rootsText) as string[];
    google(() => ({ status: 503 }), () => ({ status: 200, body: JSON.stringify(roots.slice(1)) }));
    const lines = (await run(STATUS_CRON)).map((line) => JSON.parse(line) as Record<string, unknown>);
    expect(lines.filter((line) => "alert" in line)).toEqual([{ alert: "attest_roots_changed" }]);
    expect(lines.filter((line) => "janitor" in line || "health" in line || "relay_cron" in line)).toEqual([]);
    expect(kindsMailed()).toEqual(["attest_roots_changed"]);
  });
});

describe("the list's age", () => {
  /** Runs both crons as Cloudflare would from `from` for `hours`: the status cron every 6 hours, the hourly check every hour. */
  async function days(from: number, hours: number, status: () => Answer): Promise<void> {
    google(status);
    for (let hour = 0; hour < hours; hour++) {
      const at = from + hour * HOUR_MS;
      vi.setSystemTime(at + 29 * 60_000);
      if (hour % 6 === 0) await run(STATUS_CRON);
      vi.setSystemTime(at + 47 * 60_000);
      await run(new Date(at).getUTCHours() === 3 ? DAILY_CRON : HOURLY);
    }
  }
  const gateAnswer = async () => {
    const answer = await worker.fetch(new Request("https://mcp.studium-autopilot.de/v1/link/challenge", { method: "POST", headers: { "content-type": "application/json" }, body: '{"kind":"android-key"}' }), envOf());
    return answer.status === 200 ? "on" : ((await answer.json()) as { error: string }).error;
  };

  it("counts from the last successful check: 13 days of 304s keep android-key on and mail nothing about it", async () => {
    await reset();
    const start = Date.UTC(2026, 11, 22);
    vi.useFakeTimers({ toFake: ["Date"], now: start });
    google(() => ({ status: 200, body: LIST, lastModified: LAST_MODIFIED }));
    await run(STATUS_CRON);
    await days(start, 13 * 24, () => ({ status: 304 }));
    expect(kindsMailed().filter((kind) => kind.startsWith("attest"))).toEqual([]);
    expect((await row())?.last_modified).toBe(LAST_MODIFIED);
    expect(await gateAnswer()).toBe("on");
  }, 120_000);

  it("mails attest_status_stale once 3 days pass without a successful check, once that UTC day, and is off at 14", async () => {
    await reset();
    const start = Date.UTC(2026, 11, 22);
    vi.useFakeTimers({ toFake: ["Date"], now: start });
    google(() => ({ status: 200, body: LIST, lastModified: LAST_MODIFIED }));
    await run(STATUS_CRON);
    await days(start, 3 * 24 - 1, () => ({ status: 503 }));
    expect(kindsMailed()).not.toContain("attest_status_stale");
    expect(await gateAnswer()).toBe("on");
    // Day 3, 00:47 UTC: 72 hours and more since the last successful check.
    sent.length = 0;
    await days(start + 3 * DAY_MS - HOUR_MS, 24, () => ({ status: 503 }));
    expect(kindsMailed().filter((kind) => kind === "attest_status_stale")).toEqual(["attest_status_stale"]);
    expect(sent.find((text) => text.includes("ALERT attest_status_stale"))).toContain("was last checked 3 days ago; android-key goes off 14 days after the last check");
    // Day 14 and a minute: off at the link gate (both gates: androidKeyGate.test.ts).
    vi.setSystemTime(start + 14 * DAY_MS - 60_000);
    expect(await gateAnswer()).toBe("on");
    vi.setSystemTime(start + 14 * DAY_MS + 60_000);
    expect(await gateAnswer()).toBe("android_key_off");
  }, 120_000);

  it("isn't checked while the switch is unset or malformed", async () => {
    await reset();
    vi.useFakeTimers({ toFake: ["Date"], now: Date.UTC(2026, 11, 22, 1) });
    for (const ANDROID_KEY_APP of [undefined, "not-a-switch"]) {
      const meter = metered(db);
      await run(HOURLY, { ...envOf(meter.db), ANDROID_KEY_APP } as Env);
      expect([...meter.statements.keys()].filter((sql) => sql.includes("attest_status"))).toEqual([]);
    }
    expect(kindsMailed()).not.toContain("attest_status_stale");
  });
});
