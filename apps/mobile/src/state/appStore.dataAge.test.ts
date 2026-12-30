import { afterEach, expect, it } from "vitest";
import { createDemoTransport } from "@studium-autopilot/demo";
import { openNodeDb } from "../data/testing/nodeDb";
import { dataAge } from "../screens/today/dataState";
import { createTestEnvironment } from "../services/testing/nodeDeps";
import { createAppStore, type AppStoreHandle } from "./appStore";
import { idle } from "./testing/idle";
import { until } from "./testing/until";

/** Monday 9 November 2026, 10:00 in Berlin; the app is opened again three days later. */
const T0 = Date.UTC(2026, 10, 9, 9, 0);
const LATER = T0 + 72 * 3_600_000;
const TODAY = "2026-11-12";

const stores: AppStoreHandle[] = [];
afterEach(async () => {
  while (stores.length) await stores.pop()?.close();
});

async function installed() {
  const env = createTestEnvironment();
  const store = createAppStore({ ...env.deps({ now: () => T0 }), autoRefresh: false });
  await store.actions.account.saveUniLogin("demo", "x");
  await store.actions.account.refresh();
  await store.close();
  return env;
}

it("remembers when the feeds were read though the app was ended before its refresh was (bug: days old after three days of short visits)", async () => {
  const env = await installed();
  // iOS ends the app before the refresh stores its end.
  await new Promise<void>((ended) => {
    createAppStore({
      ...env.deps({ now: () => LATER }),
      autoRefresh: true,
      openDb: async () =>
        openNodeDb(env.dbPath, (sql, params) => {
          const end = sql.includes("INTO device_value") && params[0] === "refreshRuns";
          if (end) ended();
          return !end;
        }),
    });
  });
  const store = createAppStore({ ...env.deps({ now: () => LATER + 60_000 }), autoRefresh: false });
  stores.push(store);
  await store.ready;
  expect(store.getSnapshot().connections.refresh.feedsReadAt).toEqual({ ilias: LATER, alma: LATER });
});

it("keeps a feed that was read when only its time can't be stored (bug: the refresh ended with a problem)", async () => {
  const env = await installed();
  const full = new Error("disk full");
  let refused = 0;
  const store = createAppStore({
    ...env.deps({ now: () => LATER }),
    autoRefresh: false,
    openDb: async () =>
      openNodeDb(env.dbPath, (sql, params) => {
        // Each feed's own write; the refresh's end stores the time again.
        if (sql.includes("INTO device_value") && params[0] === "feedsReadAt" && refused < 2) {
          refused++;
          throw full;
        }
        return true;
      }),
  });
  stores.push(store);
  expect(await store.actions.account.refresh()).toBe("done");
  expect(refused).toBe(2);
  expect(env.errors).toEqual([full, full]);
  expect(store.getSnapshot().connections.refresh).toMatchObject({
    problem: null,
    feedsReadAt: { ilias: LATER, alma: LATER },
  });
});

it("never shows the old date at a launch that refreshes, from the first page on", async () => {
  const env = await installed();
  const store = createAppStore({ ...env.deps({ now: () => LATER }), autoRefresh: true });
  stores.push(store);
  const seen: string[] = [];
  let pages = 0;
  store.subscribe(() => {
    const { ready, connections } = store.getSnapshot();
    if (!ready) return;
    pages++;
    const age = dataAge(connections, LATER, TODAY);
    if (age) seen.push(age.text);
  });
  await store.ready;
  await store.foreground();
  await idle(store);
  expect(pages).toBeGreaterThan(1);
  expect(seen).toEqual([]);
});

it("says how old the data is on a return while the documents still load (bug: hidden until they ended)", async () => {
  const env = createTestEnvironment();
  const setUp = createAppStore({ ...env.deps({ now: () => T0 }), autoRefresh: false });
  await setUp.actions.study.completeOnboarding({ studyStart: "WS 2025/26", track: "open" });
  await setUp.close();
  await env.secrets.set("uni.username", "demo");
  await env.secrets.set("uni.password", "x");
  const university = createDemoTransport({ clock: { now: () => LATER } });
  let release = () => undefined as void;
  const held = new Promise<void>((resolve) => (release = resolve));
  let loading = false;
  const store = createAppStore({
    ...env.deps({ now: () => LATER }),
    autoRefresh: true,
    sleep: async () => undefined,
    transport: {
      text: (request) => university.text(request),
      clearCookies: (hosts) => university.clearCookies(hosts),
      download: async (request) => {
        loading = true;
        await held;
        return university.download(request);
      },
    },
  });
  stores.push(store);
  const refresh = () => store.getSnapshot().connections.refresh;
  try {
    await store.ready;
    await until(() => expect([loading, refresh().reading]).toEqual([true, false]));
    const returned = store.foreground();
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(refresh()).toMatchObject({ running: true, reading: false });
    release();
    await returned;
  } finally {
    // Also when a check above fails: the store can't close while the download is held.
    release();
  }
  await idle(store);
});
