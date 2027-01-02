import { afterEach, describe, expect, it } from "vitest";
import type { Clock } from "@studium-autopilot/core";
import type { Db, SqlParams } from "../data/db";
import { openNodeDb } from "../data/testing/nodeDb";
import { createTestEnvironment, type TestEnvironment } from "../services/testing/nodeDeps";
import { createAppStore, type AppStoreHandle } from "./appStore";
import { idle } from "./testing/idle";
import { syncNoteOf } from "../runtime/syncNote";

/** Monday 9 November 2026, 10:00 in Berlin. */
const T0 = Date.UTC(2026, 10, 9, 9, 0);
const MINUTE = 60_000;

const stores: AppStoreHandle[] = [];
afterEach(async () => {
  while (stores.length) await stores.pop()?.close();
});

function open(
  env: TestEnvironment,
  clock: Clock,
  options: { autoRefresh?: boolean; inForeground?: boolean } = {},
): AppStoreHandle {
  const store = createAppStore({
    ...env.deps(clock),
    autoRefresh: options.autoRefresh ?? false,
    inForeground: () => options.inForeground ?? true,
  });
  stores.push(store);
  return store;
}

const kinds = (store: AppStoreHandle) => store.getSnapshot().connections.refreshRuns.map((run) => run.kind);

/** The write that ends every refresh, its run in the log. */
const runLogged = (sql: string, params: SqlParams = []) =>
  sql.includes("INTO device_value") && params[0] === "refreshRuns";

/** A launch whose app dies (killed, or a crash) at the end of any refresh; `died` resolves when it did. */
function dying(
  env: TestEnvironment,
  clock: Clock,
  autoRefresh: boolean,
): { store: AppStoreHandle; died: Promise<boolean> } {
  let die: (dead: boolean) => void = () => undefined;
  const died = new Promise<boolean>((resolve) => {
    die = resolve;
    setTimeout(() => resolve(false), 10_000);
  });
  const store = createAppStore({
    ...env.deps(clock),
    autoRefresh,
    openDb: async () => openNodeDb(env.dbPath, (sql, params) => !(runLogged(sql, params) && (die(true), true))),
  });
  return { store, died };
}

/** Throws where a full disk would: storing the run at the refresh's end. */
const fullDisk = (db: Db): Db => ({
  ...db,
  run: (sql, params) =>
    runLogged(sql, params) ? Promise.reject(new Error("database or disk is full")) : db.run(sql, params),
  transaction: (work) => db.transaction((tx) => work(fullDisk(tx))),
});

/** A demo student who refreshed once, then the app was closed. */
async function demoInstall(): Promise<TestEnvironment> {
  const env = createTestEnvironment();
  const store = open(env, { now: () => T0 });
  await store.actions.account.saveUniLogin("demo", "x");
  await store.actions.account.refresh();
  expect(store.getSnapshot().connections.refreshRuns[0]).toMatchObject({
    kind: "user",
    problem: null,
    expired: false,
    failure: null,
    unknownItems: 0,
  });
  expect(store.getSnapshot().connections.refreshRuns[0]?.downloads).toBeGreaterThan(20);
  await store.close();
  stores.splice(stores.indexOf(store), 1);
  return env;
}

describe("refresh kinds and the refresh log", () => {
  it("runs a background launch's refresh as a background refresh", async () => {
    const env = await demoInstall();
    // iOS starts the app two hours later only for the task; the store must not start its own refresh first.
    const store = open(env, { now: () => T0 + 120 * MINUTE }, { autoRefresh: true, inForeground: false });
    await store.ready;
    await store.backgroundRefresh();
    expect(kinds(store)).toEqual(["background", "user"]);
  });

  it("refreshes on app start and foreground at most every 15 minutes", async () => {
    const env = createTestEnvironment();
    let now = T0;
    const store = open(env, { now: () => now }, { autoRefresh: true });
    await store.actions.account.saveUniLogin("demo", "x");
    await store.actions.account.refresh();
    expect(kinds(store)).toEqual(["user"]);
    now += 5 * MINUTE;
    await store.foreground();
    expect(kinds(store)).toEqual(["user"]);
    now += 11 * MINUTE;
    await store.foreground();
    expect(kinds(store)).toEqual(["auto", "user"]);
    expect(store.getSnapshot().connections.refreshRuns[0]).toMatchObject({
      problem: null,
      startedAt: T0 + 16 * MINUTE,
    });
  });

  it("tries again soon after a refresh without a connection (bug: 15 minutes of old data after a tunnel)", async () => {
    const env = createTestEnvironment();
    let now = T0;
    const store = open(env, { now: () => now }, { autoRefresh: true });
    await store.actions.study.completeOnboarding({
      studyStart: "WS 2026/27",
      track: { id: "economics", of: "ecoba-po2023" },
    });
    await store.actions.account.refresh();
    expect(store.getSnapshot().connections.refreshRuns[0]).toMatchObject({ problem: "offline" });
    now += 10_000;
    await store.foreground();
    expect(kinds(store)).toEqual(["user"]);
    now += 10_000;
    await store.foreground();
    expect(kinds(store)).toEqual(["auto", "user"]);
  });

  it("knows when each feed was read, which a refresh of the documents alone doesn't change", async () => {
    const env = createTestEnvironment();
    let now = T0;
    const store = open(env, { now: () => now });
    const refresh = () => store.getSnapshot().connections.refresh;
    await store.actions.account.saveUniLogin("demo", "x");
    await store.actions.account.refresh();
    now += 60 * MINUTE;
    await store.actions.account.refresh("documents");
    expect(refresh()).toMatchObject({ lastSuccessAt: now, feedsReadAt: { ilias: T0, alma: T0 } });
    await stores.pop()?.close();
    const again = open(env, { now: () => now });
    await again.ready;
    expect(again.getSnapshot().connections.refresh).toMatchObject({
      feedsReadAt: { ilias: T0, alma: T0 },
      documentsReadAt: now,
    });
  });

  it("records a background task that iOS ended early", async () => {
    const env = await demoInstall();
    const store = open(env, { now: () => T0 + 120 * MINUTE });
    await store.backgroundRefresh(AbortSignal.abort());
    expect(store.getSnapshot().connections.refreshRuns[0]).toMatchObject({
      kind: "background",
      expired: true,
      downloads: 0,
    });
  });

  it("keeps the last 20 refreshes, also after a restart", async () => {
    const env = createTestEnvironment();
    const store = open(env, { now: () => T0 });
    await store.actions.study.completeOnboarding({
      studyStart: "WS 2026/27",
      track: { id: "economics", of: "ecoba-po2023" },
    });
    for (let i = 0; i < 21; i++) await store.actions.account.refresh();
    expect(kinds(store)).toHaveLength(20);
    await store.close();
    stores.splice(stores.indexOf(store), 1);
    const again = open(env, { now: () => T0 });
    await again.ready;
    expect(kinds(again)).toHaveLength(20);
  });
});

describe("the 15 minutes", () => {
  it("count a refresh that threw (a full disk), so the next launches don't ask ILIAS and Alma again", async () => {
    const env = createTestEnvironment();
    const store = createAppStore({
      ...env.deps({ now: () => T0 }),
      autoRefresh: false,
      openDb: async () => fullDisk(openNodeDb(env.dbPath)),
    });
    stores.push(store);
    await store.actions.study.completeOnboarding({
      studyStart: "WS 2026/27",
      track: { id: "economics", of: "ecoba-po2023" },
    });
    // The run's write fails: reported, and the refresh still ends (its marks kept in memory), never with the spinner on.
    await store.actions.account.refresh();
    expect(env.errors.some((error) => error instanceof Error && error.message.includes("disk is full"))).toBe(true);
    expect(store.getSnapshot().connections.refresh.running).toBe(false);
    await store.close();
    stores.splice(stores.indexOf(store), 1);
    const soon = open(env, { now: () => T0 + 5 * MINUTE }, { autoRefresh: true });
    await soon.foreground();
    await idle(soon);
    expect(kinds(soon)).toEqual([]);
    await soon.close();
    stores.splice(stores.indexOf(soon), 1);
    const later = open(env, { now: () => T0 + 16 * MINUTE }, { autoRefresh: true });
    await later.foreground();
    await idle(later);
    expect(kinds(later)).toEqual(["auto"]);
  });

  it("ends a refresh that threw before it began as failed, so the sync note says so", async () => {
    const env = createTestEnvironment();
    const startFails = (db: Db): Db => ({
      ...db,
      run: (sql, params) =>
        sql.includes("INTO device_value") && params?.[0] === "lastRefreshAt"
          ? Promise.reject(new Error("database or disk is full"))
          : db.run(sql, params),
      transaction: (work) => db.transaction((tx) => work(startFails(tx))),
    });
    const store = createAppStore({
      ...env.deps({ now: () => T0 }),
      autoRefresh: false,
      openDb: async () => startFails(openNodeDb(env.dbPath)),
    });
    stores.push(store);
    await store.actions.study.completeOnboarding({
      studyStart: "WS 2026/27",
      track: { id: "economics", of: "ecoba-po2023" },
    });
    await expect(store.actions.account.refresh()).rejects.toThrow("disk is full");
    expect(store.getSnapshot().connections.refresh).toMatchObject({ running: false, watched: true, outcome: "threw" });
  });

  it("names no old cause for a refresh that threw at its start, and keeps Alma closed as the run before found it", async () => {
    const env = createTestEnvironment();
    let failStart = false;
    const startFails = (db: Db): Db => ({
      ...db,
      run: (sql, params) =>
        failStart && sql.includes("INTO device_value") && params?.[0] === "lastRefreshAt"
          ? Promise.reject(new Error("database or disk is full"))
          : db.run(sql, params),
      transaction: (work) => db.transaction((tx) => work(startFails(tx))),
    });
    const store = createAppStore({
      ...env.deps({ now: () => T0 }),
      demoNetwork: "outside",
      autoRefresh: false,
      openDb: async () => startFails(openNodeDb(env.dbPath)),
    });
    stores.push(store);
    await store.actions.account.saveUniLogin("demo", "x");
    await store.actions.account.refresh();
    // Off campus now (the demo moves there after its first sync): ILIAS and Alma need eduVPN.
    await store.actions.account.refresh();
    const outside = store.getSnapshot().connections.refresh;
    expect(outside).toMatchObject({ problem: "vpn-required" });
    expect(["alma", "both"]).toContain(outside.closed);
    failStart = true;
    await expect(store.actions.account.refresh()).rejects.toThrow("disk is full");
    const threw = store.getSnapshot().connections.refresh;
    expect(threw).toMatchObject({ running: false, outcome: "threw", problem: "vpn-required", closed: outside.closed });
    expect(syncNoteOf(threw)).toEqual({ kind: "problem", failed: true, problem: null, closed: null });
    // The next refresh of the documents alone asks ILIAS only: Alma stays as closed as the run before the failure found it.
    failStart = false;
    await store.actions.account.refresh("documents");
    const closed = store.getSnapshot().connections.refresh.closed;
    expect(closed === "alma" || closed === "both").toBe(true);
  });

  it("counts the demo's two syncs in one refresh as one: its counts never start again, and its ending names all it loaded", async () => {
    const env = createTestEnvironment();
    const store = open(env, { now: () => T0 });
    // Per run (`runs`): the counts it told, and what its ending names.
    const told = new Map<number, number[]>();
    const ended = new Map<number, number>();
    const unsubscribe = store.subscribe(() => {
      const refresh = store.getSnapshot().connections.refresh;
      if (refresh.running && refresh.progress)
        told.set(refresh.runs, [...(told.get(refresh.runs) ?? []), refresh.progress.downloaded]);
      if (!refresh.running && refresh.outcome !== null) ended.set(refresh.runs, refresh.downloaded);
    });
    await store.actions.account.saveUniLogin("demo", "x");
    await store.actions.account.refresh();
    unsubscribe();
    // The run that loaded the demo: both syncs, the first version's files and the second's.
    const all = store.getSnapshot().connections.refreshRuns.find((run) => run.downloads > 0)?.downloads ?? 0;
    expect(all).toBeGreaterThan(20);
    const run = [...ended].find(([, downloaded]) => downloaded === all)?.[0];
    expect(run).toBeDefined();
    const counts = told.get(run ?? -1) ?? [];
    expect(counts.every((count, i) => i === 0 || count >= (counts[i - 1] as number))).toBe(true);
    expect(Math.max(...counts)).toBe(all);
  });

  it("let the launch after a killed refresh try once more, and one that keeps dying (a crash) wait them", async () => {
    const env = createTestEnvironment();
    const first = dying(env, { now: () => T0 }, false);
    await first.store.actions.study.completeOnboarding({
      studyStart: "WS 2026/27",
      track: { id: "economics", of: "ecoba-po2023" },
    });
    expect(await first.died).toBe(true);
    // A minute later: the killed refresh is tried again at once, and dies again.
    const retry = dying(env, { now: () => T0 + MINUTE }, true);
    expect(await retry.died).toBe(true);
    // Two in a row: no third within the 15 minutes.
    const third = open(env, { now: () => T0 + 2 * MINUTE }, { autoRefresh: true });
    await third.foreground();
    expect(third.getSnapshot().connections.refresh.running).toBe(false);
    expect(kinds(third)).toEqual([]);
    await third.close();
    stores.splice(stores.indexOf(third), 1);
    const later = open(env, { now: () => T0 + 17 * MINUTE }, { autoRefresh: true });
    await later.foreground();
    await idle(later);
    expect(kinds(later)).toEqual(["auto"]);
  });
});
