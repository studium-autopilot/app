/**
 * Test support, imported only by tests: the sync relay's server on Miniflare's D1 and R2 (workerd's own, in memory), as the
 * Worker runs it: the relay's migrations, the R2 adapter (`relayBucket.ts`), the invite gate, and a clock the test moves. It is a
 * `World`, so the relay's behaviour suites run on it as on the fake; its D1 goes through a meter, so a test reads the rows a route
 * read and wrote from D1's own `meta`. The clock starts at the fake's time of day (13:02 UTC) on the last day that time has passed,
 * so the suites' days turn where they do on the fake, whenever the tests run: at the real time, a run near midnight UTC would cross
 * it between a step and its check. R2 stamps an upload with the real time, which is then up to a day ahead of the
 * world's: the sweep sees an object younger than it is, never older, and its tests move the clock a week before a deletion.
 */
import { readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { convertV4MiniflareOptions, Miniflare } from "miniflare";
import {
  createRelay,
  inviteGate,
  metered,
  openGate,
  type RelayDb,
  type RelayDeps,
  type Usage,
} from "@studium-autopilot/relay/server";
import {
  DAY_MS,
  DEFAULT_BUDGET,
  FAKE_START,
  fakeAppAttestGate,
  isolateOver,
  relayRequestOf,
  responseOf,
  TEST_OPEN,
  worldBucket,
  type World,
  type WorldOptions,
} from "@studium-autopilot/relay/testing";
import { r2SyncBucket, type R2SyncBucket } from "./relayBucket";
import { INVITE, PEPPER, platform } from "./testing";
import { bridgedD1, D1_EXECUTOR } from "./testingD1";

export const RELAY_ORIGIN = "https://mcp.studium-autopilot.de";
const MIGRATIONS = join(dirname(fileURLToPath(import.meta.url)), "..", "migrations", "relay");

/** The relay's migrations as statements, comments dropped, in order. */
export const relayStatements = (): string[] =>
  readdirSync(MIGRATIONS)
    .filter((name) => name.endsWith(".sql"))
    .sort()
    .flatMap((name) => readFileSync(join(MIGRATIONS, name), "utf8").replace(/--.*$/gm, "").split(";"))
    .map((sql) => sql.trim())
    .filter(Boolean);

/**
 * The D1 executor, with R2's list answered inside workerd as plain data. Through Miniflare's binding proxy each listed object is a
 * stub and every property read a synchronous round trip that blocks the test's thread: on a busy PC (5.12.2026) a sweep's page of
 * 1,000 keys blocked it about 20 s, past which workerd closes the idle connection the D1 bridge reuses next ("other side closed"),
 * and the sweep's next statement failed. A test's many objects are put there too, in one request, not one proxy call each.
 */
const RELAY_EXECUTOR = `
import d1 from "./d1.mjs";
export default {
  async fetch(request, env) {
    const path = new URL(request.url).pathname;
    if (path === "/r2/seed") {
      const keys = await request.json();
      for (let at = 0; at < keys.length; at += 100) await Promise.all(keys.slice(at, at + 100).map((key) => env.SYNC.put(key, new Uint8Array(1))));
      return new Response(null, { status: 204 });
    }
    if (path !== "/r2/list") return d1.fetch(request, env);
    const page = await env.SYNC.list(await request.json());
    const objects = page.objects.map((object) => ({ key: object.key, uploaded: object.uploaded.getTime() }));
    return Response.json({ objects, truncated: page.truncated, ...(page.truncated ? { cursor: page.cursor } : {}) });
  },
};
`;

/**
 * Miniflare with the D1 executor on the relay's schema (binding `DB` there) and the bucket `SYNC`; `seed` puts a one-byte object
 * under each key inside workerd.
 */
export async function relayStorage(): Promise<{
  mf: Miniflare;
  db: RelayDb;
  r2: R2SyncBucket;
  seed(keys: string[]): Promise<void>;
}> {
  const mf = new Miniflare(
    convertV4MiniflareOptions({
      modules: [
        { type: "ESModule", path: "relay.mjs", contents: RELAY_EXECUTOR },
        { type: "ESModule", path: "d1.mjs", contents: D1_EXECUTOR },
      ],
      d1Databases: ["DB"],
      r2Buckets: ["SYNC"],
      compatibilityDate: "2026-10-15",
    }),
  );
  const db = bridgedD1(mf) as unknown as RelayDb;
  for (const sql of relayStatements()) await db.prepare(sql).run();
  const bucket = (await mf.getR2Bucket("SYNC")) as unknown as R2SyncBucket;
  const r2: R2SyncBucket = {
    put: (key, value, options) => bucket.put(key, value, options),
    get: (key) => bucket.get(key),
    delete: (keys) => bucket.delete(keys),
    async list(options = {}) {
      const response = await mf.dispatchFetch("http://r2.test/r2/list", {
        method: "POST",
        body: JSON.stringify(options),
      });
      const page = (await response.json()) as {
        objects: { key: string; uploaded: number }[];
        truncated: boolean;
        cursor?: string;
      };
      return {
        ...page,
        objects: page.objects.map((object) => ({ key: object.key, uploaded: new Date(object.uploaded) })),
      };
    },
  };
  const seed = async (keys: string[]) => {
    const response = await mf.dispatchFetch("http://r2.test/r2/seed", { method: "POST", body: JSON.stringify(keys) });
    if (response.status !== 204) throw new Error(`seed: ${response.status} ${await response.text()}`);
  };
  return { mf, db, r2, seed };
}

/** The last moment at or before `real` with the fake's time of day: the world's clock starts there. */
export const worldStart = (real: number): number => real - ((((real - FAKE_START) % DAY_MS) + DAY_MS) % DAY_MS);

export interface MiniflareWorld extends World {
  /** The world's clock. */
  now(): number;
  /** Statements and rows through the relay's D1 so far (D1's `meta`); a test takes differences. */
  usage: Usage;
  logs: Record<string, unknown>[];
  r2: R2SyncBucket;
}

export async function miniflareWorld(options: WorldOptions = {}): Promise<MiniflareWorld> {
  const { mf, db, r2 } = await relayStorage();
  let now = worldStart(Date.now());
  const clock = { now: () => now };
  const meter = metered(db);
  const logs: Record<string, unknown>[] = [];
  const pending: Promise<unknown>[] = [];
  const alerts: World["alerts"] = [];
  const deps: RelayDeps = {
    db: meter.db,
    bucket: worldBucket(r2SyncBucket(r2, clock), options),
    platform,
    clock,
    pepper: PEPPER,
    gates: [
      inviteGate({ platform, invite: INVITE }),
      openGate({ platform, terms: TEST_OPEN }),
      fakeAppAttestGate(platform),
    ],
    log: (entry) => void logs.push(entry),
    alert: (kind, numbers) => void alerts.push({ kind, numbers }),
  };
  const relay = createRelay(deps);
  return {
    origin: RELAY_ORIGIN,
    invite: INVITE,
    usage: meter.usage,
    logs,
    r2,
    async fetch(input, init) {
      const answer = await relay.fetch(await relayRequestOf(new Request(input, init)), {
        waitUntil: (promise) => void pending.push(promise),
      });
      return responseOf(answer);
    },
    async settled() {
      while (pending.length > 0) await Promise.allSettled(pending.splice(0));
    },
    advance: (ms) => void (now += ms),
    now: () => now,
    async cron(daily, budget = {}) {
      const ran = await relay.cron(daily, { ...DEFAULT_BUDGET, ...budget });
      if (ran === null) throw new Error("the relay is off: its crons don't run");
      return ran;
    },
    async objects() {
      const keys: string[] = [];
      let cursor: string | undefined;
      do {
        const page = await r2.list({ limit: 1_000, ...(cursor ? { cursor } : {}) });
        keys.push(...page.objects.map((object) => object.key));
        cursor = page.truncated ? page.cursor : undefined;
      } while (cursor);
      return keys.sort();
    },
    rows: async <T>(sql: string, ...values: (string | number | null)[]) =>
      (
        await db
          .prepare(sql)
          .bind(...values)
          .all<T>()
      ).results,
    plant: async (key, bytes) => void (await r2.put(key, bytes, { customMetadata: { v: "0" } })),
    flush: async () => void (await relay.flush()),
    isolate: () => isolateOver(createRelay(deps), pending),
    alerts,
    countsRows: true,
    dispose: () => mf.dispose(),
  };
}
