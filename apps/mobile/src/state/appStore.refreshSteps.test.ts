import { afterEach, describe, expect, it } from "vitest";
import type { Clock } from "@studium-autopilot/core";
import type { SqlParams } from "../data/db";
import { openNodeDb } from "../data/testing/nodeDb";
import { createTestEnvironment, type TestEnvironment } from "../services/testing/nodeDeps";
import { createAppStore, type AppStoreHandle } from "./appStore";
import { groupsPending } from "../screens/dates/useMissingGroups";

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
    await store.actions.account.refresh();
    expect(read()).toBeUndefined();
    now = T0 + 24 * 60 * MINUTE;
    await store.backgroundRefresh();
    expect(kinds(store)[0]).toBe("background");
    expect(read()).toBeUndefined();
    await store.actions.account.refresh();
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
    const files = {
      ...deps.files,
      writeBytes: async (...args: Parameters<typeof deps.files.writeBytes>) => {
        await enrolled;
        return deps.files.writeBytes(...args);
      },
    };
    const store = createAppStore({
      ...deps,
      files,
      autoRefresh: false,
      openDb: async () => openNodeDb(env.dbPath, note),
    });
    stores.push(store);
    await store.actions.account.saveUniLogin("demo", "x");
    await store.actions.account.refresh();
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
    const sheet = store
      .getSnapshot()
      .study.events.filter((e) => e.source === "ilias" && e.sourceUrl?.endsWith("/exc/5310130"));
    expect(sheet.map((e) => e.moduleCode)).toEqual(["S100", "S100"]);
  });
});

describe("a first sync that outlasts the foreground budget", () => {
  /** The demo's first full refresh; `step` makes ILIAS slow: every look at the clock is that much later. */
  async function firstSync(step: number, noBackgroundRefresh: boolean): Promise<{ downloads: number; ms: number }> {
    const env = createTestEnvironment();
    let now = T0;
    const clock = { now: () => (now += step) };
    const store = createAppStore({
      ...env.deps(clock),
      autoRefresh: false,
      ...(noBackgroundRefresh ? { noBackgroundRefresh: true as const } : {}),
    });
    stores.push(store);
    await store.actions.account.saveUniLogin("demo", "x");
    await store.actions.account.refresh();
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

describe("when each feed was read", () => {
  /** Opens the store after `sql` changed what the closed app had kept. */
  async function reopened(env: TestEnvironment, sql: string, params: SqlParams = []): Promise<AppStoreHandle> {
    const db = openNodeDb(env.dbPath);
    await db.run(sql, params);
    await db.close();
    const store = open(env, { now: () => T0 + 60 * MINUTE });
    await store.ready;
    return store;
  }
  const readAt = (store: AppStoreHandle) => store.getSnapshot().connections.refresh.feedsReadAt;

  it("is kept apart from the log, which drops old runs", async () => {
    const env = await demoInstall();
    const store = await reopened(env, "DELETE FROM device_value WHERE key = 'refreshRuns'");
    expect(readAt(store)).toEqual({ ilias: T0, alma: T0 });
  });

  // The week leaves out a course's classes until its group is known: an updated app that held the question back hid them silently.
  it("stands in for the courses' reading in an install from before that was kept, and no cut-off refresh takes it back", async () => {
    const env = await demoInstall();
    const store = await reopened(env, "DELETE FROM device_value WHERE key = 'documentsReadAt'");
    const connections = () => store.getSnapshot().connections;
    expect(connections().refresh).toMatchObject({ runs: 0, documentsReadAt: T0 });
    expect(groupsPending(connections())).toBe(false);
    await store.actions.account.refresh("central");
    expect(connections().refresh).toMatchObject({ documentsReadAt: T0 });
  });

  it("comes from the log in an install from before it was kept", async () => {
    const env = await demoInstall();
    const store = await reopened(env, "DELETE FROM device_value WHERE key = 'feedsReadAt'");
    expect(readAt(store)).toEqual({ ilias: T0, alma: T0 });
  });
});
