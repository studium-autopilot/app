import { afterEach, describe, expect, it } from "vitest";
import type { Clock } from "@studium-autopilot/core";
import { createTestEnvironment } from "../services/testing/nodeDeps";
import { createAppStore, type AppStoreHandle } from "./appStore";

const NOON: Clock = { now: () => Date.UTC(2026, 10, 11, 11, 0) };

const stores: AppStoreHandle[] = [];
afterEach(async () => {
  while (stores.length) await stores.pop()?.close();
});

async function open(env = createTestEnvironment(), clock: Clock = NOON) {
  const store = createAppStore(env.deps(clock));
  stores.push(store);
  await store.ready;
  return { store, env };
}

describe("the Mensa page's plans", () => {
  it("fetches the plan once, again after 30 minutes, and at once when pulled", async () => {
    let now = NOON.now();
    const { store } = await open(createTestEnvironment(), { now: () => now });
    await store.actions.saveUniLogin("demo", "x");
    await store.actions.loadMensa();
    const checked = () => store.getSnapshot().mensa.plans.morgenstelle?.checkedAt;
    expect(store.getSnapshot().mensa.plans.morgenstelle).toMatchObject({ fetchedAt: NOON.now(), problem: null });
    expect(store.getSnapshot().mensa.plans.morgenstelle?.days[0]?.date).toBe("2026-11-11");

    now += 10 * 60_000;
    await store.actions.loadMensa();
    expect(checked()).toBe(NOON.now());
    await store.actions.loadMensa(undefined, true);
    expect(checked()).toBe(now);
    now += 30 * 60_000;
    await store.actions.loadMensa();
    expect(checked()).toBe(now);
  });

  it("remembers the chosen canteen and fetches its plan", async () => {
    const { store, env } = await open();
    await store.actions.saveUniLogin("demo", "x");
    await store.actions.chooseCanteen("wilhelmstrasse");
    expect(store.getSnapshot().mensa.canteen).toBe("wilhelmstrasse");
    expect(store.getSnapshot().mensa.plans.wilhelmstrasse?.days.length).toBeGreaterThan(0);
    await store.close();
    stores.splice(stores.indexOf(store), 1);
    const { store: second } = await open(env);
    expect(second.getSnapshot().mensa.canteen).toBe("wilhelmstrasse");
  });

  it("says offline without a connection and shows no plan it never had", async () => {
    const { store } = await open();
    await store.actions.loadMensa("morgenstelle", true);
    expect(store.getSnapshot().mensa.plans.morgenstelle).toMatchObject({ days: [], fetchedAt: null, problem: "offline" });
    expect(store.getSnapshot().mensa.loading.size).toBe(0);
  });

  it("forgets the demo's plans when the demo ends", async () => {
    const { store } = await open();
    await store.actions.saveUniLogin("demo", "x");
    await store.actions.loadMensa();
    await store.actions.removeUniLogin();
    expect(store.getSnapshot().mensa.plans).toEqual({});
  });
});
