/** Rule 10: Sync relay switch is on in wrangler.toml (Philip, 28.12.); off => 404 & crons skip relay; on => serves routes (503 without bindings). */
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { inviteSpace, listFiles } from "@studium-autopilot/relay/testing";
import wranglerToml from "../wrangler.toml?raw";
import { DAILY_CRON } from "./app";
import type { D1Database } from "./d1Store";
import { base64url, INVITE, PEPPER, testDatabase } from "./testing";
import { relayStorage, RELAY_ORIGIN } from "./testingRelay";
import { topLevelBindings } from "./testingWorkerd";
import production from "./worker";

type WorkerEnv = Parameters<typeof production.fetch>[1];
let connector: { db: D1Database; dispose(): Promise<void> };
let relay: Awaited<ReturnType<typeof relayStorage>>;
beforeAll(async () => {
  [connector, relay] = await Promise.all([testDatabase(), relayStorage()]);
}, 120_000);
afterAll(() => Promise.all([connector?.dispose(), relay?.mf.dispose()]));

const envWith = (extra: Record<string, unknown>) =>
  ({
    DB: connector.db,
    RELAY: relay.db,
    SYNC: relay.r2,
    PEPPER: base64url(PEPPER),
    INVITE,
    ...extra,
  }) as unknown as WorkerEnv;
const call = (env: WorkerEnv, path: string, init?: RequestInit) =>
  production.fetch(new Request(`${RELAY_ORIGIN}${path}`, init), env);
const answer = async (res: Response) => ({ status: res.status, body: await res.text() });

describe("sync relay switch", () => {
  it("is on in wrangler.toml, over the relay's own D1 and bucket; the open gates SYNC_OPEN and LINK_OPEN stay out of it", async () => {
    expect(await topLevelBindings()).toMatchObject({ d1: ["DB", "RELAY"], r2: ["SYNC", "TEXT"], vars: ["SYNC_RELAY"] });
    expect(wranglerToml.match(/^\s*SYNC_RELAY\s*=.*$/gm)).toEqual(['SYNC_RELAY = "on"']);
    for (const name of ["SYNC_OPEN", "LINK_OPEN"])
      expect(wranglerToml).not.toMatch(new RegExp(`^\\s*${name}\\s*=`, "m"));
  }, 120_000);

  it("off => /v1/sync/* gets the connector's 404 and relay sees nothing; on => serves routes (503 without bindings)", async () => {
    const off = envWith({});
    const unknown = await answer(await call(off, "/v1/nothing"));
    expect(unknown.status).toBe(404);
    for (const path of ["/v1/sync/challenge", "/v1/sync/files", "/v1/sync/space"]) {
      expect(await answer(await call(off, path)), path).toEqual(unknown);
    }
    expect(await answer(await call(envWith({ SYNC_RELAY: "true" }), "/v1/sync/files"))).toEqual(unknown);
    expect((await relay.db.prepare("SELECT count(*) AS n FROM relay_space").all<{ n: number }>()).results).toEqual([
      { n: 0 },
    ]);

    const on = envWith({ SYNC_RELAY: "on" });
    const fetch = (input: string, init?: RequestInit) => production.fetch(new Request(input, init), on);
    const member = await inviteSpace(fetch, RELAY_ORIGIN, INVITE);
    expect((await listFiles(fetch, RELAY_ORIGIN, member)).status).toBe(200);
    expect(await answer(await call(envWith({ SYNC_RELAY: "on", RELAY: undefined }), "/v1/sync/files"))).toEqual({
      status: 503,
      body: '{"error":"relay_off"}',
    });
  });

  it("off => crons skip relay; on => crons run relay janitor/sweep", async () => {
    const lines: string[] = [];
    const spy = vi.spyOn(console, "log").mockImplementation((line: unknown) => void lines.push(String(line)));
    try {
      for (const env of [envWith({}), envWith({ SYNC_RELAY: "on" })]) {
        const work: Promise<unknown>[] = [];
        await production.scheduled({ cron: DAILY_CRON }, env, { waitUntil: (p) => void work.push(p) });
        await Promise.all(work);
      }
    } finally {
      spy.mockRestore();
    }
    const relayed = lines.filter((line) => line.includes('"relay_cron"'));
    expect(relayed).toHaveLength(1);
    expect(JSON.parse(relayed[0] as string)).toMatchObject({ relay_cron: "daily", released: 0, stopped: false });
  });
});
