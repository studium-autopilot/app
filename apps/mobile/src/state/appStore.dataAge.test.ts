import { afterEach, expect, it } from "vitest";
import { openNodeDb } from "../data/testing/nodeDb";
import { dataAge } from "../screens/today/dataState";
import { createTestEnvironment } from "../services/testing/nodeDeps";
import { createAppStore, type AppStoreHandle } from "./appStore";
import { idle } from "./testing/idle";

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
