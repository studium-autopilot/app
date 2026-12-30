/** `mensa` on closed days: the feed lists meals for them too, so the opening hours decide, and an answer without them says so. */
import { createDemoTransport } from "@studium-autopilot/demo";
import { createSession, type Transport, type TransportRequest } from "@studium-autopilot/uni";
import { describe, expect, it } from "vitest";
import { createMensaSource, HOURS_MAX_AGE_MS, MENSA_MAX_AGE_MS, type MensaPlan } from "../mensa";
import { callTool, errorOf, fixedClock, testHandler } from "../testing";

type Site = Transport["text"];
const noThrottle = { acquire: async () => () => undefined };
const isHours = (request: TransportRequest) => request.url.includes("/oeffnungszeiten/");
const down = (request: TransportRequest) => ({ status: 503, url: request.url, headers: {}, body: "" });

/** The demo's Studierendenwerk, which `change` can answer for, and what it was asked. The clock starts on Monday, 16 November 2026. */
function world(options: { shut?: boolean; change?: (request: TransportRequest, demo: Site) => ReturnType<Site> } = {}) {
  let now = fixedClock().now();
  const clock = { now: () => now };
  const demo = createDemoTransport({ clock: fixedClock(), ...(options.shut ? { mensa: "break" as const } : {}) });
  const asked: string[] = [];
  const transport: Transport = {
    ...demo,
    text: (request) => {
      asked.push(isHours(request) ? "hours" : "plan");
      return options.change ? options.change(request, demo.text) : demo.text(request);
    },
  };
  const session = createSession({ service: "mensa", transport, throttle: noThrottle, userAgent: "test" });
  return { source: createMensaSource({ session, clock }), asked, pass: (ms: number) => void (now += ms) };
}

async function ask(source: { plan: () => Promise<MensaPlan> } | ReturnType<typeof world>["source"], args: object) {
  const { handle } = await testHandler({ mensa: source });
  return callTool(handle, "mensa", { ...args });
}

const page = (title: string, label: string, text: string) =>
  `<div class="opening_hours"><div class="title">${title}</div><div class="opening_hours--time"><div>${label}</div><div>${text}</div></div></div>`;

describe("mensa and the opening hours", () => {
  it("says a canteen is closed inside a closure, though the feed lists meals, and when it opens again", async () => {
    const result = await ask(world({ shut: true }).source, { date: "tomorrow" });
    expect(errorOf(result)).toMatchObject({
      code: "not_available",
      message: "Mensa Morgenstelle is closed on Tue 17 Nov (closed 2026-11-14 to 2026-11-18).",
      hint: expect.stringContaining("opens again on Thu 19 Nov") as string,
    });
    const open = await ask(world({ shut: true }).source, { date: "2026-11-19" });
    expect((open.structuredContent as { meals: unknown[] }).meals.length).toBeGreaterThan(0);
  });

  it("says a canteen is closed on a weekday it never opens", async () => {
    const saturday = { date: "2026-11-21" };
    const mensa = errorOf(await ask(world().source, saturday));
    expect(mensa.message).toBe("Mensa Morgenstelle is closed on Sat 21 Nov.");
    expect(mensa.hint).toContain("Mon 23 Nov");
    // The Cafeteria Wilhelmstraße opens on Saturdays: no plan that day, but not closed.
    const cafeteria = errorOf(await ask(world().source, { ...saturday, canteen: "cafeteria-wilhelmstrasse" }));
    expect(cafeteria.message).toContain("No meals published");
  });

  it("gives the meals without a word about the hours on an open day, and says so when they couldn't be read", async () => {
    const open = (await ask(world().source, {})).structuredContent as Record<string, unknown>;
    expect(open.meals).toBeDefined();
    expect(open.note).toBeUndefined();
    const site = world({ change: async (request, demo) => (isHours(request) ? down(request) : demo(request)) });
    const unread = (await ask(site.source, {})).structuredContent as Record<string, unknown>;
    expect(unread.meals).toEqual(open.meals);
    expect(unread.note).toContain("may be closed");
  });

  it("promises no day it opens again when the hours couldn't be read", async () => {
    const site = world({ change: async (request, demo) => (isHours(request) ? down(request) : demo(request)) });
    const sunday = errorOf(await ask(site.source, { canteen: "morgenstelle", date: "2026-12-27" }));
    expect(sunday.message).toBe("Mensa Morgenstelle is closed on Sun 27 Dec.");
    expect(sunday.hint).not.toContain("opens again");
    expect(sunday.hint).toContain("may be closed longer");
  });

  it("says so too when the overview doesn't name the canteen", async () => {
    const site = world({
      change: async (request, demo) =>
        isHours(request)
          ? { status: 200, url: request.url, headers: {}, body: page("Prinz Karl", "Aktuell", "geschlossen") }
          : demo(request),
    });
    expect((await ask(site.source, {})).structuredContent).toHaveProperty("note");
  });

  it("knows a closure while the plan is down", async () => {
    const site = world({
      shut: true,
      change: async (request, demo) => (isHours(request) ? demo(request) : down(request)),
    });
    expect(errorOf(await ask(site.source, {})).message).toContain("is closed on Mon 16 Nov");
  });

  it("follows the overview when a canteen closes for now, and when Prinz Karl opens again", async () => {
    const closed = errorOf(await ask(world().source, { canteen: "prinz-karl" }));
    expect(closed.message).toBe("Mensa Prinz Karl is closed until further notice.");
    const site = world({
      change: async (request, demo) =>
        isHours(request)
          ? {
              status: 200,
              url: request.url,
              headers: {},
              body:
                page("Prinz Karl", "Mo - Fr", "11:30 Uhr - 14:00 Uhr") + page("Morgenstelle", "Aktuell", "geschlossen"),
            }
          : demo(request),
    });
    expect(errorOf(await ask(site.source, { canteen: "prinz-karl" })).message).toContain("No meals published");
    const morgenstelle = errorOf(await ask(site.source, { canteen: "morgenstelle" }));
    expect(morgenstelle.message).toBe("Mensa Morgenstelle is closed until further notice.");
    expect(morgenstelle.hint).toBe("Other canteens: wilhelmstrasse, cafeteria-morgenstelle, cafeteria-wilhelmstrasse.");
  });
});

describe("reading the opening hours", () => {
  it("reads one overview for all canteens of its kind and keeps it longer than a plan", async () => {
    const site = world();
    await site.source.plan("morgenstelle");
    await site.source.plan("wilhelmstrasse");
    expect([...site.asked].sort()).toEqual(["hours", "plan", "plan"]);
    site.pass(MENSA_MAX_AGE_MS);
    await site.source.plan("morgenstelle");
    expect(site.asked.filter((what) => what === "hours")).toHaveLength(1);
    site.pass(HOURS_MAX_AGE_MS);
    await site.source.plan("morgenstelle");
    expect(site.asked.filter((what) => what === "hours")).toHaveLength(2);
  });

  it("asks again with the next plan when they couldn't be read, and keeps the last ones through an outage", async () => {
    let up = false;
    const site = world({ change: async (request, demo) => (isHours(request) && !up ? down(request) : demo(request)) });
    expect((await site.source.plan("morgenstelle")).opening).toBeUndefined();
    up = true;
    expect((await site.source.plan("morgenstelle")).opening).toBeUndefined();
    site.pass(MENSA_MAX_AGE_MS);
    expect((await site.source.plan("morgenstelle")).opening?.closed).toBe(false);
    up = false;
    site.pass(HOURS_MAX_AGE_MS);
    expect((await site.source.plan("morgenstelle")).opening?.closed).toBe(false);
  });
});
