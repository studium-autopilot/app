import type { Clock } from "@studium-autopilot/core";
import type { Transport } from "@studium-autopilot/uni";
import { afterEach, describe, expect, it } from "vitest";
import { createTestEnvironment } from "../services/testing/nodeDeps";
import { createAppStore, type AppStoreHandle } from "./appStore";

/** Tuesday 29 December 2026, 12:00 in Berlin: the canteens are closed for Christmas while their feed lists the days after. */
const T0 = Date.UTC(2026, 11, 29, 11, 0);

const open: AppStoreHandle[] = [];
afterEach(async () => {
  while (open.length) await open.pop()?.close();
});

const FEED = JSON.stringify({
  "621": {
    menus: [
      { menuDate: "2027-01-07", menuLine: "Tagesmenü", menu: ["Linsen"], studentPrice: "3,70", guestPrice: "8,35" },
    ],
  },
});
const HOURS = `<div class="opening_hours"><div class="title">Morgenstelle</div>
  <div class="opening_hours--time"><div>23.12.26.-06.01.27</div><div>geschlossen</div></div></div>`;

/** The Studierendenwerk's site; `hours` null: its overview answers 503. */
function site(hours: () => string | null | Promise<string | null>) {
  const asked: string[] = [];
  const transport: Transport = {
    text: async (request) => {
      const path = new URL(request.url).pathname;
      asked.push(path);
      const body = path.startsWith("/wp-json/") ? FEED : await hours();
      return { status: body === null ? 503 : 200, url: request.url, headers: {}, body: body ?? "" };
    },
    download: async () => {
      throw new Error("nothing to download");
    },
    clearCookies: async () => undefined,
  };
  return { transport, asked };
}

function openStore(transport: Transport, env = createTestEnvironment(), start = T0) {
  let now = start;
  const clock: Clock = { now: () => now };
  const store = createAppStore({ ...env.deps(clock), autoRefresh: false, transport });
  open.push(store);
  return { store, env, wait: (ms: number) => void (now += ms) };
}

describe("the Mensa page's data", () => {
  it("reads the closures with the plan, keeps them when the overview fails later, and asks again only when due", async () => {
    let hours: string | null = HOURS;
    const { transport, asked } = site(() => hours);
    const { store, wait } = openStore(transport);
    await store.ready;
    expect(await store.actions.mensa.loadMensa("morgenstelle")).toBe("done");
    const { mensa } = store.getSnapshot();
    expect(mensa.plans.morgenstelle?.days[0]?.meals[0]).toMatchObject({ studentPrice: 370, guestPrice: 835 });
    expect(mensa.openings.morgenstelle?.closures).toEqual([{ start: "2026-12-23", end: "2027-01-06" }]);
    expect(mensa.loading.size).toBe(0);

    wait(31 * 60_000);
    await store.actions.mensa.loadMensa("morgenstelle");
    expect(asked.filter((path) => path === "/oeffnungszeiten/")).toHaveLength(1);

    hours = null;
    wait(6 * 60 * 60_000);
    expect(await store.actions.mensa.loadMensa("morgenstelle")).toBe("done");
    expect(asked.filter((path) => path === "/oeffnungszeiten/")).toHaveLength(2);
    expect(store.getSnapshot().mensa.openings.morgenstelle?.closures).toHaveLength(1);
  });

  it("reads the hours again with the next plan when the last read failed", async () => {
    let hours: string | null = null;
    const { transport } = site(() => hours);
    const { store, wait } = openStore(transport);
    await store.ready;
    await store.actions.mensa.loadMensa("morgenstelle");
    expect(store.getSnapshot().mensa.openings).toEqual({});
    hours = HOURS;
    wait(31 * 60_000);
    await store.actions.mensa.loadMensa("morgenstelle");
    expect(store.getSnapshot().mensa.openings.morgenstelle?.closures).toHaveLength(1);
  });

  it("keeps an answer that arrives after the demo began out of the demo", async () => {
    let asked = () => {};
    const waiting = new Promise<void>((resolve) => (asked = resolve));
    let answer = (_: string) => {};
    const late = new Promise<string>((resolve) => (answer = resolve));
    const { transport } = site(() => (asked(), late));
    const { store } = openStore(transport);
    await store.ready;
    const load = store.actions.mensa.loadMensa("morgenstelle");
    await waiting;
    expect(await store.actions.account.saveUniLogin("demo", "demo")).toBe("demo");
    answer(HOURS);
    await load;
    const { plans, openings, loading } = store.getSnapshot().mensa;
    expect({ plans, openings, loading: loading.size }).toEqual({ plans: {}, openings: {}, loading: 0 });
  });

  it("keeps both of two filters tapped before the first is stored", async () => {
    const { store } = openStore(site(() => HOURS).transport);
    await store.ready;
    const { leaveOut } = store.actions.mensa;
    await Promise.all([leaveOut("allergen:milk", true), leaveOut("kind:wheat", true)]);
    expect(store.getSnapshot().mensa.prefs.without).toEqual(["allergen:milk", "kind:wheat"]);
    await leaveOut("allergen:milk", false);
    expect(store.getSnapshot().mensa.prefs.without).toEqual(["kind:wheat"]);
  });

  it("keeps the filter and the price group over a restart", async () => {
    const { transport } = site(() => HOURS);
    const { store, env } = openStore(transport);
    await store.ready;
    await store.actions.mensa.setPrefs({ diet: "vegan" });
    await store.actions.mensa.setPrefs({ price: "guest", without: ["allergen:milk"] });
    await open.pop()?.close();
    const again = openStore(transport, env);
    await again.store.ready;
    expect(again.store.getSnapshot().mensa.prefs).toEqual({
      price: "guest",
      diet: "vegan",
      without: ["allergen:milk"],
    });
  });
});
