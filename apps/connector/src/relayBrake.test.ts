/** Rule 10: Relay brake protects connector routes (never refuses/slows them), stops relay at step 3 without D1, and trips on shared limits. */
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { metered } from "@studium-autopilot/relay/server";
import type { SendEmail } from "./alertMail";
import { createWorker, type Env, type Sources } from "./app";
import type { D1Database } from "./d1Store";
import { FREE_LIMITS, type AccountUsage } from "./healthRules";
import { base64url, INVITE, PEPPER, testDatabase } from "./testing";
import { analyticsAnswer, stubAnalytics } from "./testingAnalytics";
import { relayStorage, RELAY_ORIGIN } from "./testingRelay";
import production from "./worker";

const HOURLY = "47 * * * *";
const ACCOUNT = "0123456789abcdef0123456789abcdef";
const TOKEN = "test-analytics-token-not-a-secret-00000";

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

const NO_SOURCES = {
  central: { load: async () => ({ kind: "unavailable" }) },
  mensa: { plan: async () => ({ kind: "unavailable" }) },
} as unknown as Sources;
const setBrake = (step: number) =>
  relay.db
    .prepare("UPDATE relay_brake SET step = ?1, until = ?2, reasons = 'test'")
    .bind(step, Date.now() + 3_600_000)
    .run();

function world(
  extra: { [K in keyof Env]?: Env[K] | undefined } = {},
  worker: ReturnType<typeof createWorker> = production,
) {
  const sent: string[] = [];
  const binding: SendEmail = { send: async (m) => void sent.push(m.text) };
  const env = {
    DB: connector.db,
    RELAY: relay.db,
    SYNC: relay.r2,
    PEPPER: base64url(PEPPER),
    INVITE,
    ALERT_MAIL: binding,
    ALERT_TO: "alerts@example.com",
    SYNC_RELAY: "on",
    ...extra,
  } as Env;
  const work: Promise<unknown>[] = [];
  const context = { waitUntil: (p: Promise<unknown>) => void work.push(p) };
  const settled = async () => {
    while (work.length > 0) await Promise.allSettled(work.splice(0));
  };
  const kinds = () => sent.flatMap((t) => [...t.matchAll(/^(?:ALERT|WARNING) ([a-z0-9_]+)$/gm)].map((m) => m[1]));
  const call = (method: string, path: string, body?: string) =>
    worker.fetch(
      new Request(`${RELAY_ORIGIN}${path}`, {
        method,
        ...(body === undefined ? {} : { body, headers: { "content-type": "application/json" } }),
      }),
      env,
      context,
    );
  const cron = async (c: string) => {
    await worker.scheduled({ cron: c }, env, context);
    await settled();
  };
  return { env, sent, kinds, call, cron, settled };
}

const CONNECTOR_ROUTES: [string, string, string?][] = [
  ["GET", "/.well-known/oauth-authorization-server"],
  ["POST", "/mcp", "{}"],
  ["POST", "/open/mcp", JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list" })],
  ["POST", "/v1/link", "{}"],
  ["PUT", "/v1/snapshot", "{}"],
  ["PUT", "/v1/text", "{}"],
];

describe("relay brake isolation and triggering", () => {
  it("never refuses or alters connector routes at step 3, while stopping relay routes without asking D1", async () => {
    await setBrake(3);
    const meter = metered(relay.db);
    const on = world({ RELAY: meter.db });
    const off = world({ SYNC_RELAY: undefined });
    for (const [method, path, body] of CONNECTOR_ROUTES) {
      const [braked, plain] = [await on.call(method, path, body), await off.call(method, path, body)];
      expect(braked.status, `${method} ${path}`).toBe(plain.status);
      expect(await braked.text(), `${method} ${path}`).not.toMatch(/relay_(paused|full)/);
    }
    expect((await on.call("GET", "/v1/sync/files")).status).toBe(503);
    const asked = meter.usage.statements;
    for (const [method, path] of [
      ["POST", "/v1/sync/challenge"],
      ["PUT", "/v1/sync/files/x"],
      ["DELETE", "/v1/sync/space"],
    ]) {
      const res = await on.call(method as string, path as string, "{}");
      expect([res.status, ((await res.json()) as { error: string }).error]).toEqual([503, "relay_paused"]);
    }
    await on.settled();
    expect(meter.usage.statements).toBe(asked);
  });

  it("raises the brake on shared free-limit analytics, and never blocks connector cron when relay D1 hangs", async () => {
    const usage = (shares: Partial<Record<keyof AccountUsage, number>>): AccountUsage =>
      Object.fromEntries(
        Object.entries(FREE_LIMITS).map(([k, l]) => [k, Math.round((shares[k as keyof AccountUsage] ?? 0) * l)]),
      ) as unknown as AccountUsage;
    stubAnalytics(() => ({ status: 200, body: analyticsAnswer(usage({ requests: 0.86 })) }));
    const on = world({ CF_ANALYTICS_TOKEN: TOKEN, CF_ACCOUNT_ID: ACCOUNT });
    await on.cron(HOURLY);
    const [row] = (
      await relay.db.prepare("SELECT step, reasons FROM relay_brake").all<{ step: number; reasons: string }>()
    ).results;
    expect(row).toEqual({ step: 2, reasons: "requests" });
    expect(on.kinds().sort()).toEqual(["free_half", "relay_writes_paused"]);

    const hung = () => new Promise<never>(() => undefined);
    const stmt = { bind: () => stmt, all: hung, run: hung, first: hung, raw: hung };
    const hungWorker = createWorker(() => NO_SOURCES, undefined, { relayFindingsMs: 200 });
    const stuck = world(
      { RELAY: { prepare: () => stmt, batch: hung } as unknown as Env["RELAY"], INVITE: undefined },
      hungWorker,
    );
    await hungWorker.scheduled({ cron: HOURLY }, stuck.env, { waitUntil: () => undefined });
    await vi.waitFor(() => expect(stuck.kinds().sort()).toEqual(["invite_unset", "relay_unanswered"]), {
      timeout: 5_000,
      interval: 50,
    });
  }, 30_000);
});
