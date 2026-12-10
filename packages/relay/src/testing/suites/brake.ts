/**
 * Test support: the brake (design §3a). Each step refuses exactly its routes with its scope and every other route answers as
 * before; the relay stops by itself at its own share of requests and of D1's rows read, with no word from Cloudflare's analytics;
 * a flood on `challenge` stops only the routes no device's credential carries, and a flood without a valid credential on any path
 * (unknown, refused Origin, forged or missing credential) stops counting at that same budget. Steps come from the brake row (as the hourly check
 * or another isolate leaves it) or from the counts this isolate reads back; a refusal carries `retry-after`.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { toDayNumber, type IsoDate } from "@studium-autopilot/core";
import { AUTH_PROBES, BRAKE_READ_MS, BUDGETS, relayRouteNames } from "../../server";
import { inviteSpace, joinSpace, listFiles, newPathId, newSealedLabel, newToken, putFile, sealedBytes, type Member } from "../fake/client";
import { DAY_MS, type StartWorld, type World } from "./world";

const json = { "content-type": "application/json" };

export function brakeSuite(name: string, start: StartWorld, options: { countsRows: boolean }): void {
  describe(`the brake: ${name}`, () => {
    let world: World;
    beforeAll(async () => void (world = await start()), 120_000);
    afterAll(() => world?.dispose?.());

    const url = (path: string) => `${world.origin}/v1/sync/${path}`;
    const post = (path: string, body: unknown, member?: Member) => world.fetch(url(path), { method: "POST", headers: { ...json, ...(member ? { authorization: member.authorization } : {}) }, body: JSON.stringify(body) });
    const put = (member: Member, pathId = newPathId()) => putFile(world.fetch, world.origin, member, pathId, sealedBytes(1), 29 + 4096);
    /** The brake as the hourly check or another isolate leaves it: `step` until the end of the UTC day. */
    const setBrake = async (step: number) => {
      const until = (toDayNumber((await day()).day as IsoDate) + 1) * DAY_MS;
      await world.rows("UPDATE relay_brake SET step = ?1, until = ?2, reasons = 'test' WHERE id = 1", step, step === 0 ? 0 : until);
      // Isolates read the brake row at most once a minute.
      world.advance(BRAKE_READ_MS);
    };
    /** The day row's counts, after this isolate's are in it: its requests' work after their answers (`waitUntil`) ended first. */
    async function day() {
      await world.settled();
      await world.flush();
      const [row] = await world.rows<{ day: string; requests: number; unauthenticated: number; rows_read: number }>("SELECT day, requests, unauthenticated, rows_read FROM relay_day ORDER BY day DESC LIMIT 1");
      if (!row) throw new Error("no day row");
      return row;
    }
    const nextDay = async () => {
      await setBrake(0);
      world.advance(DAY_MS);
    };

    /** One call of every route, each with what it needs made beforehand (at step 0): the route's name → its answer. */
    async function everyRoute(): Promise<() => Promise<Record<string, { status: number; error?: string; scope?: string; retry: boolean }>>> {
      const first = await inviteSpace(world.fetch, world.origin, world.invite);
      const second = await joinSpace(world.fetch, world.origin, first);
      const third = await joinSpace(world.fetch, world.origin, first);
      const doomed = await inviteSpace(world.fetch, world.origin, world.invite);
      const pathId = newPathId();
      expect((await put(first, pathId)).status).toBe(200);
      const lookup = newToken();
      expect((await post("join", { lookup, blob: newToken() }, first)).status).toBe(201);
      const { challenge } = (await (await post("challenge", { kind: "invite" })).json()) as { challenge: string };
      const calls: Record<string, () => Promise<Response>> = {
        challenge: () => post("challenge", { kind: "invite" }),
        space: () => post("space", { challenge, token: newToken(), proof: { kind: "invite", invite: world.invite } }),
        space_delete: () => world.fetch(url("space"), { method: "DELETE", headers: { authorization: doomed.authorization } }),
        // The claim before the next join, which replaces the space's open one.
        join_claim: () => post("join/claim", { lookup, token: newToken() }),
        join: () => post("join", { lookup: newToken(), blob: newToken() }, second),
        label: () => world.fetch(url("label"), { method: "PUT", headers: { ...json, authorization: second.authorization }, body: JSON.stringify({ label: newSealedLabel() }) }),
        list: () => listFiles(world.fetch, world.origin, second),
        get: () => world.fetch(url(`files/${pathId}`), { headers: { authorization: second.authorization } }),
        put: () => put(first),
        device_delete: () => world.fetch(url(`devices/${third.slot}`), { method: "DELETE", headers: { authorization: first.authorization } }),
      };
      expect(Object.keys(calls).sort()).toEqual(relayRouteNames().sort());
      return async () => {
        const answers: Record<string, { status: number; error?: string; scope?: string; retry: boolean }> = {};
        for (const [route, call] of Object.entries(calls)) {
          const response = await call();
          const body = response.status === 503 ? ((await response.json()) as { error?: string; scope?: string }) : {};
          answers[route] = { status: response.status, ...body, retry: Number(response.headers.get("retry-after")) > 0 };
        }
        return answers;
      };
    }

    const OPEN = { challenge: 200, space: 201, space_delete: 204, join: 201, join_claim: 201, label: 204, list: 200, get: 200, put: 200, device_delete: 204 };
    const FULL = { status: 503, error: "relay_full", scope: "new_devices", retry: true };
    const PAUSED = { status: 503, error: "relay_paused", scope: "writes", retry: true };
    const OFF = { status: 503, error: "relay_paused", retry: true };
    const open = (except: string[]) => Object.fromEntries(Object.entries(OPEN).filter(([route]) => !except.includes(route)).map(([route, status]) => [route, { status, retry: false }]));

    it.each([
      [0, {}],
      [1, { space: FULL, join_claim: FULL }],
      [2, { space: FULL, join_claim: FULL, put: PAUSED }],
      [3, Object.fromEntries(Object.keys(OPEN).map((route) => [route, OFF]))],
    ] as const)("at step %i refuses exactly its routes with its scope, every other route answers as before", async (step, refused) => {
      await setBrake(0);
      const call = await everyRoute();
      await setBrake(step);
      expect(await call()).toEqual({ ...open(Object.keys(refused)), ...refused });
      // Step 3 answers every path, an unknown one too, before anything else.
      if (step === 3) {
        expect((await world.fetch(url("nothing"))).status).toBe(503);
        // Off is held in memory until it ends, without asking D1.
        world.advance(DAY_MS);
      }
      await setBrake(0);
    }, 120_000);

    it("stops at its own 30 % of the day's requests with nothing from Cloudflare, and again the next UTC day", async () => {
      await nextDay();
      const member = await inviteSpace(world.fetch, world.origin, world.invite);
      const etag = (await listFiles(world.fetch, world.origin, member)).headers.get("etag") ?? "";
      const before = await day();
      await world.rows("UPDATE relay_day SET requests = ?1 WHERE day = ?2", BUDGETS.requests - 100, before.day);
      world.advance(BRAKE_READ_MS);
      const statuses: number[] = [];
      for (let i = 0; i < 110; i++) statuses.push((await listFiles(world.fetch, world.origin, member, etag)).status);
      expect(statuses.filter((status) => status === 304)).toHaveLength(100);
      expect(statuses.slice(100)).toEqual(Array(10).fill(503));
      // The step is raised and announced in the `waitUntil` work of the answer that reached the budget, which D1 can show done
      // before that work has its answer: the alert is looked for once the work has ended, as the Worker mails it only then.
      await world.settled();
      const [brake] = await world.rows<{ step: number; reasons: string }>("SELECT step, reasons FROM relay_brake");
      expect(brake).toEqual({ step: 3, reasons: "requests" });
      expect(world.alerts.filter((alert) => alert.kind === "relay_off")).toHaveLength(1);
      // Another isolate learns it from the brake row.
      expect((await world.isolate().fetch(url("files"), { headers: { authorization: member.authorization } })).status).toBe(503);
      world.advance(DAY_MS);
      expect((await listFiles(world.fetch, world.origin, member, etag)).status).toBe(304);
    }, 120_000);

    it.skipIf(!options.countsRows)("stops at its own 30 % of the day's D1 rows read with nothing from Cloudflare", async () => {
      await nextDay();
      const member = await inviteSpace(world.fetch, world.origin, world.invite);
      for (let i = 0; i < 5; i++) expect((await put(member)).status).toBe(200);
      const before = await day();
      await world.rows("UPDATE relay_day SET rows_read = ?1 WHERE day = ?2", BUDGETS.rowsRead - 100, before.day);
      world.advance(BRAKE_READ_MS);
      let served = 0;
      while ((await listFiles(world.fetch, world.origin, member)).status === 200) served++;
      // A changed list of 5 files reads about a dozen rows: the relay stops within a few lists of the budget, not past it by more
      // than one request's rows.
      expect(served).toBeGreaterThan(0);
      expect(served).toBeLessThan(20);
      const after = await day();
      expect(after.rows_read).toBeGreaterThanOrEqual(BUDGETS.rowsRead);
      expect(after.rows_read).toBeLessThan(BUDGETS.rowsRead + 100);
      const [brake] = await world.rows<{ step: number; reasons: string }>("SELECT step, reasons FROM relay_brake");
      expect(brake).toEqual({ step: 3, reasons: "rowsRead" });
    }, 120_000);

    it("a flood on challenge stops only the routes without a device's credential, and leaves the devices' requests", async () => {
      await nextDay();
      const call = await everyRoute();
      const before = await day();
      const flood = BUDGETS.unauthenticated - before.unauthenticated;
      for (let i = 0; i < flood; i++) expect((await post("challenge", { kind: "invite" })).status).toBe(200);
      // Past the sub-budget: refused, and no longer counted in the devices' requests.
      for (let i = 0; i < 300; i++) expect((await post("challenge", { kind: "invite" })).status).toBe(503);
      expect(await call()).toEqual({ ...open(["challenge", "space", "join_claim"]), challenge: FULL, space: FULL, join_claim: FULL });
      const after = await day();
      expect(after.unauthenticated).toBe(BUDGETS.unauthenticated + 300 + 3);
      expect(after.requests - before.requests).toBeLessThanOrEqual(flood + Object.keys(OPEN).length);
      world.advance(DAY_MS);
      expect((await post("challenge", { kind: "invite" })).status).toBe(200);
    }, 300_000);

    it("a flood without a valid credential on any path stops counting at its own budget, and the devices' sync stays on", async () => {
      await nextDay();
      const member = await inviteSpace(world.fetch, world.origin, world.invite);
      const etag = (await listFiles(world.fetch, world.origin, member)).headers.get("etag") ?? "";
      const before = await day();
      // 20 requests short of the relay's, 10 short of the sub-budget: of the flood, only those 10 count.
      await world.rows("UPDATE relay_day SET requests = ?1, unauthenticated = ?2 WHERE day = ?3", BUDGETS.requests - 20, BUDGETS.unauthenticated - 10, before.day);
      world.advance(BRAKE_READ_MS);
      const forged = `Bearer ${member.space}.${member.slot}.${newToken()}`;
      const junk: [number, () => Promise<Response>][] = [
        [404, () => world.fetch(url("nothing"))],
        [404, () => world.fetch(url("files/"), { headers: { authorization: member.authorization } })],
        [405, () => world.fetch(url("files"), { method: "POST" })],
        [403, () => world.fetch(url("files"), { headers: { origin: "https://example.com", authorization: member.authorization } })],
        [401, () => world.fetch(url("files"), { headers: { authorization: forged } })],
        [401, () => world.fetch(url("files"), { headers: { authorization: "Bearer not.a.credential" } })],
        [401, () => world.fetch(url("files"))],
      ];
      // Past the sub-budget an isolate checks only a few unknown credentials a minute in D1 (`probes.ts`); the rest wait a minute.
      const checked = { forged: 0, waited: 0 };
      for (let i = 0; i < 50; i++) {
        for (const [status, call] of junk) {
          const answer = (await call()).status;
          if (status === 401 && answer === 503) checked.waited++;
          else expect(answer).toBe(status);
          if (status === 401 && answer === 401) checked.forged++;
        }
      }
      expect(checked.waited).toBeGreaterThan(0);
      // 50 without a credential, which never reach D1, and 100 with one: past the budget at most a minute's checks of those.
      expect(checked.forged + checked.waited).toBe(150);
      expect(checked.forged).toBeLessThanOrEqual(50 + AUTH_PROBES.perMinute + 10);
      // Past the sub-budget the three routes are refused as well, and count no more than the rest.
      for (let i = 0; i < 10; i++) expect((await post("challenge", { kind: "invite" })).status).toBe(503);
      for (let i = 0; i < 5; i++) expect((await listFiles(world.fetch, world.origin, member, etag)).status).toBe(304);
      const after = await day();
      expect(after.unauthenticated).toBe(BUDGETS.unauthenticated - 10 + 50 * junk.length + 10);
      expect(after.requests).toBe(BUDGETS.requests - 20 + 10 + 5);
      const [brake] = await world.rows<{ step: number }>("SELECT step FROM relay_brake");
      expect(brake?.step).toBeLessThan(3);
      expect((await world.isolate().fetch(url("files"), { headers: { authorization: member.authorization, "if-none-match": etag } })).status).toBe(304);
    }, 300_000);
  });
}
