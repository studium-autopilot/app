/**
 * A Lernplan change is applied once at most, whatever runs at the same time and wherever the app is killed: one transaction
 * writes the ticks, the share, the record and the done mark (`planDone`), the mark is set in memory before it queues, and a
 * listing drops it only when asked for after the change was done (`common.ts#keptDone`, the decks' K58 rule).
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import type { AppHttp } from "@studium-autopilot/connector/client";
import type { SqlParams } from "../data/db";
import { openNodeDb } from "../data/testing/nodeDb";
import { closeStore, closeStores, DEMO_REFRESH_TEST_MS, linked, open } from "./testing/connectorStore";
import { AFTER, BEFORE, deletes, fetches, heldListing, installWithPlan, intercept, reopen, s100, WEB_PLAN_ID } from "./testing/planStore";

vi.setConfig({ testTimeout: DEMO_REFRESH_TEST_MS, hookTimeout: DEMO_REFRESH_TEST_MS });

afterEach(closeStores);

/**
 * Until `held()` reaches `n`: the listings asked for are held by the server before the change is applied. A wait of 50 ms of the
 * wall clock stood for that, which a busy PC can outlast before the request goes out.
 */
const heldAt = (held: () => number, n: number) => vi.waitFor(() => expect(held()).toBeGreaterThanOrEqual(n), { timeout: 60_000 });

/** What the install's database holds of the change: S100's chapters 3–5 ticked, the share, the done mark, the records. */
async function stored(dbPath: string) {
  const db = openNodeDb(dbPath);
  const ticks = await db.all<{ key: string; value: string }>("SELECT key, value FROM user_row WHERE kind = 'tick' AND deleted = 0", []);
  const done = (n: number) => ticks.some((row) => row.key === `S100:WS 2026/27:${n}` && (JSON.parse(row.value) as { done: boolean }).done);
  const setting = await db.get<{ value: string }>("SELECT value FROM user_row WHERE kind = 'setting' AND key = 'studyPlan'", []);
  const values = new Map((await db.all<{ key: string; value: string }>("SELECT key, value FROM device_value", [])).map((row) => [row.key, JSON.parse(row.value) as unknown]));
  await db.close();
  return {
    ticks: [3, 4, 5].map(done),
    share: setting ? (JSON.parse(setting.value) as { sharePercent: number | null }).sharePercent : null,
    done: ((values.get("connector") as { planDone?: string[] } | undefined)?.planDone ?? []).includes(WEB_PLAN_ID),
    records: ((values.get("assistantChanges") as unknown[] | undefined) ?? []).length,
  };
}

/** Where the apply transaction dies: at a tick it writes, at its record, at its commit. */
const KILLS: [string, (sql: string, params: SqlParams, began: boolean) => boolean][] = [
  ["its second tick", (sql, params, began) => began && sql.includes("user_row") && params[1] === "S100:WS 2026/27:4"],
  ["its record", (sql, params, began) => began && sql.includes("device_value") && params[0] === "assistantChanges"],
  ["its commit", (sql, _params, began) => began && sql === "COMMIT"],
];

describe("a Lernplan change applied once at most", () => {
  it.each(KILLS)("keeps all of it or none when the app is killed at %s, and applies it once after", async (_name, at) => {
    const first = await installWithPlan();
    let kill: () => void = () => undefined;
    const killed = new Promise<void>((resolve) => (kill = resolve));
    let began = false;
    let dead = false;
    // Opening applies what waits (the foreground's check-in); the database dies inside that transaction.
    await reopen(first, first.server.deps.http, (sql, params) => {
      if (sql === "BEGIN IMMEDIATE" && fetches(first.server) > 0) began = true;
      if (dead || !at(sql, params, began)) return true;
      dead = true;
      kill();
      return false;
    });
    await killed;
    expect(await stored(first.env.dbPath)).toEqual({ ticks: [false, false, false], share: null, done: false, records: 0 });
    const { store, server } = await open({ env: first.env, server: first.server });
    await store.actions.checkPlanChanges();
    expect(s100(store)).toEqual(AFTER);
    expect(store.getSnapshot().assistantChanges).toHaveLength(1);
    await closeStore(store);
    expect(await stored(first.env.dbPath)).toEqual({ ticks: [true, true, true], share: 60, done: true, records: 1 });
    expect(deletes(server)).toBe(1);
  });

  it("keeps the done mark the apply transaction stored when the app is killed right after its commit, before any other write", async () => {
    const first = await installWithPlan();
    let kill: () => void = () => undefined;
    const killed = new Promise<void>((resolve) => (kill = resolve));
    let dead = false;
    // Offline for the DELETE, and dead the moment the commit went through: only the transaction can have stored the mark.
    const http: AppHttp = async (request) => (request.method === "DELETE" ? null : first.server.deps.http(request));
    const die = () => {
      dead = true;
      kill();
    };
    await reopen(first, http, (sql) => {
      if (dead) return false;
      if (sql === "COMMIT" && fetches(first.server) > 0) setTimeout(die, 0);
      return true;
    });
    await killed;
    expect(await stored(first.env.dbPath)).toEqual({ ticks: [true, true, true], share: 60, done: true, records: 1 });
    // The server still lists it: the next run deletes it without fetching it again.
    const { store } = await open({ env: first.env, server: first.server });
    await store.actions.refreshConnections();
    await store.actions.checkPlanChanges();
    expect([fetches(first.server), deletes(first.server)]).toEqual([1, 1]);
    expect(store.getSnapshot().assistantChanges).toHaveLength(1);
  });

  it("isn't applied when Trennen ends its connection while the change is fetched", async () => {
    const { store, server } = await linked("plan");
    let ending: Promise<unknown> | null = null;
    let answered = false;
    // Trennen has ended the connection on the server and stored that when its listing goes out (`link.ts#endConnection`); the
    // screens hear of it only when the action is done, which waits for this fetch, so the routes tell.
    const endedThenListed = () => {
      const routes = server.routes();
      const end = routes.indexOf("DELETE /v1/link/grant/grant-claude.ai");
      return end >= 0 && routes.slice(end + 1).includes("GET /v1/link");
    };
    intercept(server, (inner): AppHttp => async (request) => {
      const answer = await inner(request);
      if (!ending && request.method === "GET" && request.url.includes("/v1/plan/")) {
        ending = store.actions.endConnection("grant-claude.ai");
        await vi.waitFor(() => expect(endedThenListed()).toBe(true), { timeout: 30_000 });
        answered = true;
      }
      return answer;
    });
    await store.actions.checkPlanChanges();
    expect(await ending).toBe(true);
    // The change came back whole after Trennen and still isn't applied.
    expect([answered, fetches(server), s100(store), store.getSnapshot().assistantChanges]).toEqual([true, 1, BEFORE, []]);
    expect(store.getSnapshot().connector.connections.map((connection) => connection.id)).not.toContain("grant-claude.ai");
  });

  it("stays done when a listing lands while the change is applied, its DELETE fails and the app restarts", async () => {
    const first = await installWithPlan();
    let releaseListing: () => void = () => undefined;
    const listingGate = new Promise<void>((resolve) => (releaseListing = resolve));
    let releaseFetch: () => void = () => undefined;
    const fetchGate = new Promise<void>((resolve) => (releaseFetch = resolve));
    let armed = false;
    let listingsHeld = 0;
    const http: AppHttp = async (request) => {
      if (request.method === "GET" && request.url.endsWith("/v1/link")) await (listingsHeld++, listingGate);
      if (request.method === "GET" && request.url.includes("/v1/plan/")) await fetchGate;
      if (request.method === "DELETE" && request.url.includes("/v1/plan/")) return null;
      return first.server.deps.http(request);
    };
    // The listing asked for before the change was applied is released the moment the apply transaction begins.
    const store = await reopen(first, http, (sql) => {
      if (armed && sql === "BEGIN IMMEDIATE") {
        armed = false;
        releaseListing();
      }
      return true;
    });
    const listing = store.actions.refreshConnections();
    await heldAt(() => listingsHeld, 1);
    armed = true;
    releaseFetch();
    await listing;
    await store.actions.checkPlanChanges();
    expect(s100(store)).toEqual(AFTER);
    expect(store.getSnapshot().assistantChanges).toHaveLength(1);
    await closeStore(store);
    expect(await stored(first.env.dbPath)).toMatchObject({ done: true, records: 1 });
    // The server still lists it: its DELETE never arrived. The next run deletes it and applies nothing.
    const again = await open({ env: first.env, server: first.server });
    await again.store.actions.refreshConnections();
    await again.store.actions.checkPlanChanges();
    expect(again.store.getSnapshot().assistantChanges).toHaveLength(1);
    expect(fetches(first.server)).toBe(1);
    expect(deletes(first.server)).toBeGreaterThanOrEqual(1);
    expect(again.store.getSnapshot().connector.linked).toBe(true);
  });

  it("stays done when two listings from before the change came arrive after it was applied and its DELETE failed", async () => {
    const { store, server } = await linked("plan");
    const listing = heldListing({ beforeChange: true });
    intercept(server, listing.wrap);
    listing.hold(2);
    const staleA = store.actions.refreshConnections();
    const staleB = store.actions.refreshConnections();
    await heldAt(listing.held, 2);
    listing.failDelete(true);
    await store.actions.checkPlanChanges();
    expect(s100(store)).toEqual(AFTER);
    // Each stale answer is heard on its own; both were asked for before the change was done, so neither may drop its id.
    listing.deliver();
    await staleA;
    listing.deliver();
    await staleB;
    // Rückgängig, then the server lists the change again (its DELETE failed): it stays undone.
    await store.actions.undoAssistantChanges();
    listing.failDelete(false);
    await store.actions.refreshConnections();
    await store.actions.checkPlanChanges();
    expect(s100(store)).toEqual(BEFORE);
    expect(fetches(server)).toBe(1);
  });

  it("isn't applied again after Rückgängig by a listing asked for before it was applied", async () => {
    const { store, server } = await linked("plan");
    const listing = heldListing();
    intercept(server, listing.wrap);
    listing.hold();
    const stale = store.actions.refreshConnections();
    await heldAt(listing.held, 1);
    listing.failDelete(true);
    await store.actions.checkPlanChanges();
    expect(await store.actions.undoAssistantChanges()).toMatchObject({ kept: 0 });
    listing.deliver();
    await stale;
    listing.failDelete(false);
    await store.actions.refreshConnections();
    await store.actions.checkPlanChanges();
    expect(s100(store)).toEqual(BEFORE);
    expect([fetches(server), store.getSnapshot().assistantChanges.length]).toEqual([1, 0]);
  });
});
