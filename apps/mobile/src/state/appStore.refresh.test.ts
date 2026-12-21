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

function open(env: TestEnvironment, clock: Clock, options: { autoRefresh?: boolean; inForeground?: boolean } = {}): AppStoreHandle {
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
const runLogged = (sql: string, params: SqlParams = []) => sql.includes("INTO device_value") && params[0] === "refreshRuns";

/** A launch whose app dies (killed, or a crash) at the end of any refresh; `died` resolves when it did. */
function dying(env: TestEnvironment, clock: Clock, autoRefresh: boolean): { store: AppStoreHandle; died: Promise<boolean> } {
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
  run: (sql, params) => (runLogged(sql, params) ? Promise.reject(new Error("database or disk is full")) : db.run(sql, params)),
  transaction: (work) => db.transaction((tx) => work(fullDisk(tx))),
});

/** A demo student who refreshed once, then the app was closed. */
async function demoInstall(): Promise<TestEnvironment> {
  const env = createTestEnvironment();
  const store = open(env, { now: () => T0 });
  await store.actions.saveUniLogin("demo", "x");
  await store.actions.refresh();
  expect(store.getSnapshot().connections.refreshRuns[0]).toMatchObject({ kind: "user", problem: null, expired: false, failure: null, unknownItems: 0 });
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
    await store.actions.completeOnboarding({ studyStart: "WS 2026/27", track: { id: "economics", of: "ecoba-po2023" } });
    await store.actions.refresh();
    expect(kinds(store)).toEqual(["user"]);
    now += 5 * MINUTE;
    await store.foreground();
    expect(kinds(store)).toEqual(["user"]);
    now += 11 * MINUTE;
    await store.foreground();
    expect(kinds(store)).toEqual(["auto", "user"]);
    expect(store.getSnapshot().connections.refreshRuns[0]).toMatchObject({ problem: "offline", startedAt: T0 + 16 * MINUTE });
  });

  it("records a background task that iOS ended early", async () => {
    const env = await demoInstall();
    const store = open(env, { now: () => T0 + 120 * MINUTE });
    await store.backgroundRefresh(AbortSignal.abort());
    expect(store.getSnapshot().connections.refreshRuns[0]).toMatchObject({ kind: "background", expired: true, downloads: 0 });
  });

  it("keeps the last 20 refreshes, also after a restart", async () => {
    const env = createTestEnvironment();
    const store = open(env, { now: () => T0 });
    await store.actions.completeOnboarding({ studyStart: "WS 2026/27", track: { id: "economics", of: "ecoba-po2023" } });
    for (let i = 0; i < 21; i++) await store.actions.refresh();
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
    const store = createAppStore({ ...env.deps({ now: () => T0 }), autoRefresh: false, openDb: async () => fullDisk(openNodeDb(env.dbPath)) });
    stores.push(store);
    await store.actions.completeOnboarding({ studyStart: "WS 2026/27", track: { id: "economics", of: "ecoba-po2023" } });
    // The run's write fails: reported, and the refresh still ends (its marks kept in memory), never with the spinner on.
    await store.actions.refresh();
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
      run: (sql, params) => (sql.includes("INTO device_value") && params?.[0] === "lastRefreshAt" ? Promise.reject(new Error("database or disk is full")) : db.run(sql, params)),
      transaction: (work) => db.transaction((tx) => work(startFails(tx))),
    });
    const store = createAppStore({ ...env.deps({ now: () => T0 }), autoRefresh: false, openDb: async () => startFails(openNodeDb(env.dbPath)) });
    stores.push(store);
    await store.actions.completeOnboarding({ studyStart: "WS 2026/27", track: { id: "economics", of: "ecoba-po2023" } });
    await expect(store.actions.refresh()).rejects.toThrow("disk is full");
    expect(store.getSnapshot().connections.refresh).toMatchObject({ running: false, watched: true, outcome: "threw" });
  });

  it("names no old cause for a refresh that threw at its start, and keeps Alma closed as the run before found it", async () => {
    const env = createTestEnvironment();
    let failStart = false;
    const startFails = (db: Db): Db => ({
      ...db,
      run: (sql, params) =>
        failStart && sql.includes("INTO device_value") && params?.[0] === "lastRefreshAt" ? Promise.reject(new Error("database or disk is full")) : db.run(sql, params),
      transaction: (work) => db.transaction((tx) => work(startFails(tx))),
    });
    const store = createAppStore({
      ...env.deps({ now: () => T0 }), demoNetwork: "outside", autoRefresh: false, openDb: async () => startFails(openNodeDb(env.dbPath)),
    });
    stores.push(store);
    await store.actions.saveUniLogin("demo", "x");
    await store.actions.refresh();
    // Off campus now (the demo moves there after its first sync): ILIAS and Alma need eduVPN.
    await store.actions.refresh();
    const outside = store.getSnapshot().connections.refresh;
    expect(outside).toMatchObject({ problem: "vpn-required" });
    expect(["alma", "both"]).toContain(outside.closed);
    failStart = true;
    await expect(store.actions.refresh()).rejects.toThrow("disk is full");
    const threw = store.getSnapshot().connections.refresh;
    expect(threw).toMatchObject({ running: false, outcome: "threw", problem: "vpn-required", closed: outside.closed });
    expect(syncNoteOf(threw)).toEqual({ kind: "problem", failed: true, problem: null, closed: null });
    // The next refresh of the documents alone asks ILIAS only: Alma stays as closed as the run before the failure found it.
    failStart = false;
    await store.actions.refresh("documents");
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
      if (refresh.running && refresh.progress) told.set(refresh.runs, [...(told.get(refresh.runs) ?? []), refresh.progress.downloaded]);
      if (!refresh.running && refresh.outcome !== null) ended.set(refresh.runs, refresh.downloaded);
    });
    await store.actions.saveUniLogin("demo", "x");
    await store.actions.refresh();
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
    await first.store.actions.completeOnboarding({ studyStart: "WS 2026/27", track: { id: "economics", of: "ecoba-po2023" } });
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

describe("Alma's page Belegungen", () => {
  it("is read once a day by the app's own refreshes, never by the background task", async () => {
    const env = await demoInstall();
    let now = T0 + 5 * MINUTE;
    const store = open(env, { now: () => now });
    await store.ready;
    const read = () => store.getSnapshot().connections.refreshRuns[0]?.feeds?.enrollments;
    // The demo student registered for nothing: the first refresh read that for the demo semester.
    expect(read()).toBe("none");
    expect(store.getSnapshot().enrollments).toEqual({ on: "2026-11-09", state: "none", semester: "WS 2026/27" });
    await store.actions.refresh();
    expect(read()).toBeUndefined();
    now = T0 + 24 * 60 * MINUTE;
    await store.backgroundRefresh();
    expect(kinds(store)[0]).toBe("background");
    expect(read()).toBeUndefined();
    await store.actions.refresh();
    expect(read()).toBe("none");
    expect(store.getSnapshot().enrollments?.on).toBe("2026-11-10");
  });

  it("is read while the documents sync: they don't wait for Alma's login at one request per 2 s", async () => {
    const env = createTestEnvironment();
    const writes: string[] = [];
    // The documents' files wait for Belegungen to be stored: a refresh that reads them only after the documents never gets there,
    // and the wait ends after 3 s instead.
    let stored: () => void = () => undefined;
    let waitedOut = false;
    const enrolled = new Promise<void>((resolve) => {
      const limit = setTimeout(() => {
        waitedOut = true;
        resolve();
      }, 3_000);
      // Stored in time: the rest of the refresh may take as long as it takes.
      stored = () => {
        clearTimeout(limit);
        resolve();
      };
    });
    const note = (sql: string, params: SqlParams) => {
      if (sql.includes("INTO doc_course")) writes.push("documents");
      if (sql.includes("INTO device_value") && params[0] === "enrollments") {
        writes.push("enrollments");
        stored();
      }
      return true;
    };
    const deps = env.deps({ now: () => T0 });
    const files = { ...deps.files, writeBytes: async (...args: Parameters<typeof deps.files.writeBytes>) => {
      await enrolled;
      return deps.files.writeBytes(...args);
    } };
    const store = createAppStore({ ...deps, files, autoRefresh: false, openDb: async () => openNodeDb(env.dbPath, note) });
    stores.push(store);
    await store.actions.saveUniLogin("demo", "x");
    await store.actions.refresh();
    expect(waitedOut).toBe(false);
    expect(writes.indexOf("documents")).toBeGreaterThanOrEqual(0);
    expect(writes.indexOf("documents")).toBeLessThan(writes.indexOf("enrollments"));
  });
});

describe("the ILIAS calendar on the first refresh", () => {
  it("is read again after the first sync, so deadlines have their module at once (bug: only from the second refresh)", async () => {
    const env = await demoInstall();
    const store = open(env, { now: () => T0 + 5 * MINUTE });
    await store.ready;
    const sheet = store.getSnapshot().study.events.filter((e) => e.source === "ilias" && e.sourceUrl?.endsWith("/exc/5310130"));
    expect(sheet.map((e) => e.moduleCode)).toEqual(["S100", "S100"]);
  });
});

describe("a first sync that outlasts the foreground budget", () => {
  /** The demo's first full refresh; `step` makes ILIAS slow: every look at the clock is that much later. */
  async function firstSync(step: number, noBackgroundRefresh: boolean): Promise<{ downloads: number; ms: number }> {
    const env = createTestEnvironment();
    let now = T0;
    const clock = { now: () => (now += step) };
    const store = createAppStore({ ...env.deps(clock), autoRefresh: false, ...(noBackgroundRefresh ? { noBackgroundRefresh: true as const } : {}) });
    stores.push(store);
    await store.actions.saveUniLogin("demo", "x");
    await store.actions.refresh();
    const run = store.getSnapshot().connections.refreshRuns[0];
    return { downloads: run?.downloads ?? 0, ms: run?.ms ?? 0 };
  }

  it("finishes in that one refresh where no background refresh would continue it (the Windows app)", async () => {
    const all = (await firstSync(0, false)).downloads;
    const desktop = await firstSync(500, true);
    expect(desktop.ms).toBeGreaterThan(5 * MINUTE);
    expect(desktop.downloads).toBe(all);
  }, 120_000);

  it("stops at the budget on iOS, whose background task continues it", async () => {
    const all = (await firstSync(0, false)).downloads;
    const phone = await firstSync(500, false);
    expect(phone.ms).toBeGreaterThan(5 * MINUTE);
    expect(phone.downloads).toBeLessThan(all);
  }, 120_000);
});
