/**
 * The sync relay's brake in the production Worker (`worker.ts`, design §3a): no step ever refuses or changes a connector route,
 * each called at every step; off answers before D1; a step an isolate sets is mailed once a UTC day; the hourly cron asks
 * Cloudflare's analytics (stubbed) for the shared limits, brakes the relay by them and mails `free_half`, also while the relay is
 * off, and mails `analytics_unset` or `analytics_failed` while the relay is on and the analytics can't be read. A brake the
 * analytics raise after the check stopped waiting for them is still written: the invocation lasts until it is.
 */
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { BUDGETS, metered } from "@studium-autopilot/relay/server";
import type { SendEmail } from "./alertMail";
import { createWorker, type Env, type Sources } from "./app";
import type { D1Database } from "./d1Store";
import { FREE_LIMITS, type AccountUsage } from "./healthRules";
import { base64url, INVITE, PEPPER, testDatabase } from "./testing";
import { analyticsAnswer, stubAnalytics } from "./testingAnalytics";
import { relayStorage, RELAY_ORIGIN } from "./testingRelay";
import production from "./worker";

const HOURLY = "47 * * * *";
const DAILY = "17 3 * * *";
const ACCOUNT = "0123456789abcdef0123456789abcdef";
const TOKEN = "test-analytics-token-not-a-secret-00000";
const DAY_MS = 86_400_000;
const utcToday = () => new Date().toISOString().slice(0, 10);

let connector: { db: D1Database; dispose(): Promise<void> };
let relay: Awaited<ReturnType<typeof relayStorage>>;
beforeAll(async () => {
  [connector, relay] = await Promise.all([testDatabase(), relayStorage()]);
}, 120_000);
afterAll(() => Promise.all([connector?.dispose(), relay?.mf.dispose()]));
beforeEach(async () => {
  await connector.db.prepare("DELETE FROM alert_mail").run();
  await relay.db.prepare("UPDATE relay_brake SET step = 0, until = 0, reasons = ''").run();
  await relay.db.prepare("DELETE FROM relay_day").run();
});
afterEach(() => vi.unstubAllGlobals());

const NO_SOURCES = { central: { load: async () => ({ kind: "unavailable" }) }, mensa: { plan: async () => ({ kind: "unavailable" }) } } as unknown as Sources;
const setBrake = (step: number) => relay.db.prepare("UPDATE relay_brake SET step = ?1, until = ?2, reasons = 'test'").bind(step, Date.now() + 3_600_000).run();

/** A fresh environment (a new isolate of the Worker: its own connector, relay and outbox), its mails and its `waitUntil` work. */
function world(extra: Partial<Env> = {}, worker: ReturnType<typeof createWorker> = production) {
  const sent: string[] = [];
  const binding: SendEmail = { send: async (message) => void sent.push(message.text) };
  const env = { DB: connector.db, RELAY: relay.db, SYNC: relay.r2, PEPPER: base64url(PEPPER), INVITE, ALERT_MAIL: binding, ALERT_TO: "alerts@example.com", SYNC_RELAY: "on", ...extra } as Env;
  const work: Promise<unknown>[] = [];
  const context = { waitUntil: (promise: Promise<unknown>) => void work.push(promise) };
  const settled = async () => {
    while (work.length > 0) await Promise.allSettled(work.splice(0));
  };
  const kinds = () => sent.flatMap((text) => [...text.matchAll(/^(?:ALERT|WARNING) ([a-z0-9_]+)$/gm)].map((match) => match[1]));
  const call = (method: string, path: string, body?: string) => worker.fetch(new Request(`${RELAY_ORIGIN}${path}`, { method, ...(body === undefined ? {} : { body, headers: { "content-type": "application/json" } }) }), env, context);
  const cron = async (cron: string) => {
    await worker.scheduled({ cron }, env, context);
    await settled();
  };
  return { env, sent, kinds, call, cron, settled, worker, context };
}

/** Every connector route, as a client without credentials calls it: each answers the same with the relay braked or switched off. */
const CONNECTOR: [string, string, string?][] = [
  ["GET", "/"],
  ["GET", "/.well-known/oauth-protected-resource"],
  ["GET", "/.well-known/oauth-protected-resource/mcp"],
  ["GET", "/.well-known/oauth-authorization-server"],
  ["GET", "/authorize"],
  ["POST", "/token", "{}"],
  ["POST", "/register", "{}"],
  ["POST", "/revoke", "{}"],
  ["POST", "/mcp", "{}"],
  ["POST", "/open/mcp", JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list" })],
  ["POST", "/v1/link/challenge", "{}"],
  ["POST", "/v1/link", "{}"],
  ["POST", "/v1/link/code", "{}"],
  ["GET", "/v1/link"],
  ["DELETE", "/v1/link"],
  ["PUT", "/v1/snapshot", "{}"],
  ["POST", "/v1/snapshot/checked", "{}"],
  ["PUT", "/v1/text", "{}"],
  ["DELETE", "/v1/text"],
  ["POST", "/v1/link/grant/g/acknowledge", "{}"],
  ["DELETE", "/v1/link/grant/g"],
  ["GET", "/v1/deck/d"],
  ["DELETE", "/v1/deck/d"],
  ["GET", "/v1/plan/p"],
  ["DELETE", "/v1/plan/p"],
  ["GET", "/v1/nothing"],
];

describe("the relay's brake beside the connector", () => {
  it.each([1, 2, 3])("at step %i refuses no connector route: each answers as with the relay switched off", async (step) => {
    await setBrake(step);
    const on = world();
    const off = world({ SYNC_RELAY: undefined });
    for (const [method, path, body] of CONNECTOR) {
      const [braked, plain] = [await on.call(method, path, body), await off.call(method, path, body)];
      const text = await braked.text();
      expect(braked.status, `${method} ${path}`).toBe(plain.status);
      expect(text, `${method} ${path}`).not.toMatch(/relay_(paused|full)/);
    }
    // The relay's own paths do meet it.
    const listed = await on.call("GET", "/v1/sync/files");
    expect(listed.status).toBe(step === 3 ? 503 : 401);
  }, 120_000);

  it("off, answers every relay path 503 without asking D1", async () => {
    await setBrake(3);
    const meter = metered(relay.db);
    const off = world({ RELAY: meter.db });
    expect((await off.call("GET", "/v1/sync/files")).status).toBe(503);
    const asked = meter.usage.statements;
    for (const [method, path] of [["POST", "/v1/sync/challenge"], ["PUT", "/v1/sync/files/x"], ["DELETE", "/v1/sync/space"], ["GET", "/v1/sync/nothing"]]) {
      const answer = await off.call(method as string, path as string, method === "GET" ? undefined : "{}");
      expect([answer.status, ((await answer.json()) as { error: string }).error]).toEqual([503, "relay_paused"]);
    }
    await off.settled();
    expect(meter.usage.statements).toBe(asked);
  });

  it("mails a step an isolate sets once a UTC day, however many isolates meet it", async () => {
    await relay.db.prepare("INSERT INTO relay_day (day, requests) VALUES (?1, ?2)").bind(utcToday(), BUDGETS.requests - 1).run();
    const first = world();
    expect((await first.call("GET", "/v1/sync/files")).status).toBe(401);
    await first.settled();
    expect((await first.call("GET", "/v1/sync/files")).status).toBe(503);
    await first.settled();
    const second = world();
    expect((await second.call("GET", "/v1/sync/files")).status).toBe(503);
    await second.settled();
    expect([...first.kinds(), ...second.kinds()]).toEqual(["relay_off"]);
  });
});

describe("the hourly check of the shared limits (Cloudflare's analytics, stubbed)", () => {
  const usage = (shares: Partial<Record<keyof AccountUsage, number>>): AccountUsage =>
    Object.fromEntries(Object.entries(FREE_LIMITS).map(([key, limit]) => [key, Math.round((shares[key as keyof AccountUsage] ?? 0) * limit)])) as unknown as AccountUsage;
  const brake = async () => (await relay.db.prepare("SELECT step, reasons FROM relay_brake").all<{ step: number; reasons: string }>()).results[0];

  it("brakes the relay by the shared limits and mails free_half and the step, each once a UTC day", async () => {
    const graphql = stubAnalytics(() => ({ status: 200, body: analyticsAnswer(usage({ requests: 0.86, r2ClassA: 0.4 })) }));
    const on = world({ CF_ANALYTICS_TOKEN: TOKEN, CF_ACCOUNT_ID: ACCOUNT });
    await on.cron(HOURLY);
    expect(await brake()).toEqual({ step: 2, reasons: "requests" });
    expect(on.kinds().sort()).toEqual(["free_half", "relay_writes_paused"]);
    expect(on.sent[0]).toContain("requests 86,000 of 100,000 (86 %)");
    // The next hour, the same: nothing mailed again that UTC day; the daily run asks Cloudflare nothing.
    await on.cron(HOURLY);
    await on.cron(DAILY);
    expect(on.kinds().sort()).toEqual(["free_half", "relay_writes_paused"]);
    expect(graphql.calls).toHaveLength(2);
    // The brake holds until 00:00 UTC.
    const [row] = (await relay.db.prepare("SELECT until FROM relay_brake").all<{ until: number }>()).results;
    expect(row?.until).toBe((Math.floor(Date.now() / DAY_MS) + 1) * DAY_MS);
  });

  it("asks while the relay is off too, for the connector's sake, but brakes nothing and misses no token", async () => {
    stubAnalytics(() => ({ status: 200, body: analyticsAnswer(usage({ d1RowsWritten: 0.97 })) }));
    const off = world({ SYNC_RELAY: undefined, CF_ANALYTICS_TOKEN: TOKEN, CF_ACCOUNT_ID: ACCOUNT });
    await off.cron(HOURLY);
    expect(off.kinds()).toEqual(["free_half"]);
    expect(await brake()).toEqual({ step: 0, reasons: "" });
    const quiet = world({ SYNC_RELAY: undefined });
    await quiet.cron(HOURLY);
    expect(quiet.kinds()).toEqual([]);
  });

  it("mails analytics_unset while the relay is on without the token, and asks nothing; analytics_failed when Cloudflare refuses", async () => {
    const graphql = stubAnalytics(() => ({ status: 403, body: { errors: [{ message: "not authorized" }] } }));
    const unset = world({ CF_ACCOUNT_ID: ACCOUNT });
    await unset.cron(HOURLY);
    await unset.cron(HOURLY);
    expect(unset.kinds()).toEqual(["analytics_unset"]);
    expect(graphql.calls).toEqual([]);
    const refused = world({ CF_ANALYTICS_TOKEN: TOKEN, CF_ACCOUNT_ID: ACCOUNT });
    await refused.cron(HOURLY);
    expect(refused.kinds()).toEqual(["analytics_failed"]);
    expect(refused.sent[0]).toContain("(http)");
    expect(await brake()).toEqual({ step: 0, reasons: "" });
  });

  it("still raises the brake when Cloudflare answers after the check stopped waiting: the findings are waited on to their end", async () => {
    const late = world({ CF_ANALYTICS_TOKEN: TOKEN, CF_ACCOUNT_ID: ACCOUNT }, createWorker(() => NO_SOURCES, undefined, { relayFindingsMs: 200 }));
    // Workers end an invocation once every promise handed to `waitUntil` has settled, and cancel the I/O still pending: here
    // Cloudflare's answer, after 1 s, then never arrives. The check gives up on the findings after 0.2 s and mails without them.
    let ended: Promise<unknown> = new Promise(() => undefined);
    let mailedBefore = false;
    stubAnalytics(async () => {
      const cancelled = await Promise.race([ended.then(() => true), new Promise<boolean>((resolve) => setTimeout(() => resolve(false), 1_000))]);
      if (cancelled) return new Promise<never>(() => undefined);
      mailedBefore = late.sent.length > 0;
      return { status: 200, body: analyticsAnswer(usage({ requests: 0.86 })) };
    });
    await late.worker.scheduled({ cron: HOURLY }, late.env, late.context);
    ended = late.settled();
    await ended;
    expect(await brake()).toEqual({ step: 2, reasons: "requests" });
    expect([late.kinds(), mailedBefore]).toEqual([["relay_unanswered"], true]);
  });

  it("mails the relay's own budget at half from its counts, with no word from Cloudflare", async () => {
    await relay.db.prepare("INSERT INTO relay_day (day, rows_written, creations) VALUES (?1, ?2, ?3)").bind(utcToday(), BUDGETS.rowsWritten / 2, BUDGETS.creations / 2).run();
    const on = world();
    await on.cron(DAILY);
    expect(on.kinds().sort()).toEqual(["relay_budget_half", "relay_creations_day"]);
  });
});

describe("a relay whose database never answers", () => {
  const hung = () => new Promise<never>(() => undefined);
  const statement = { bind: () => statement, all: hung, run: hung, first: hung, raw: hung };

  it.each([HOURLY, DAILY])("holds back nothing of the connector's check (%s): its alert goes out, with relay_unanswered", async (cron) => {
    const worker = createWorker(() => NO_SOURCES, undefined, { relayFindingsMs: 1_000 });
    // Without INVITE the connector's own check finds `invite_unset`.
    const stuck = world({ RELAY: { prepare: () => statement, batch: hung } as unknown as Env["RELAY"], INVITE: undefined }, worker);
    // Its relay work never settles, so it is never awaited whole: only the mail is.
    await stuck.worker.scheduled({ cron }, stuck.env, stuck.context);
    await vi.waitFor(() => expect(stuck.kinds().sort()).toEqual(["invite_unset", "relay_unanswered"]), { timeout: 10_000, interval: 50 });
    expect(stuck.sent[0]).toContain("didn't finish within 1 s");
  }, 30_000);
});
