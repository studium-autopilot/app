/**
 * The meal plans the `mensa` tool reads: half an hour per canteen, the last good plan when the feed fails, `unavailable` only
 * without one, one fetch at a time (`busy` at once for another canteen, never a wait), and none for five minutes after a failed
 * one. The feed is invented in its real shape.
 */
import { createSession, type TextResponse, type Transport } from "@studium-autopilot/uni";
import { describe, expect, it } from "vitest";
import { createMensaSource, MENSA_MAX_AGE_MS, MENSA_RETRY_MS } from "./mensa";
import { MONDAY_MS } from "./testing";

const feed = (date: string, number = "621") =>
  JSON.stringify({
    [number]: {
      canteenId: number,
      canteen: "Küche Mensa Beispiel",
      menus: [{ id: "1", menuLine: "Tagesmenü", studentPrice: "3,70", menuDate: date, menu: ["Kartoffelgratin", "Blattsalat"], meats: [], icons: ["V"], filtersInclude: [], allergens: ["ML"], additives: [] }],
    },
  });

function world(answers: (() => TextResponse | Promise<TextResponse>)[], runningMs?: number) {
  let now = MONDAY_MS;
  const urls: string[] = [];
  const transport: Transport = {
    text: async (request) => {
      urls.push(request.url);
      const next = answers.shift();
      if (!next) throw new Error("no more answers");
      return next();
    },
    download: async () => {
      throw new Error("no downloads");
    },
    clearCookies: async () => undefined,
  };
  const clock = { now: () => now };
  const session = createSession({ service: "mensa", transport, throttle: { acquire: async () => () => undefined }, userAgent: "test" });
  return { source: createMensaSource({ session, clock, ...(runningMs === undefined ? {} : { runningMs }) }), urls, advance: (ms: number) => void (now += ms) };
}

const ok = (date = "2026-11-16", number = "621"): TextResponse => ({ status: 200, url: "https://www.my-stuwe.de/", headers: {}, body: feed(date, number) });
const busy = (): TextResponse => ({ status: 503, url: "https://www.my-stuwe.de/", headers: {}, body: "" });

describe("createMensaSource", () => {
  it("keeps a canteen's plan for half an hour, then reads the feed again", async () => {
    const { source, urls, advance } = world([ok, () => ok("2026-11-17")]);
    const first = await source.plan("morgenstelle");
    advance(MENSA_MAX_AGE_MS - 1);
    expect(await source.plan("morgenstelle")).toEqual(first);
    expect(urls).toHaveLength(1);
    advance(1);
    const second = await source.plan("morgenstelle");
    expect(urls).toHaveLength(2);
    expect(second.kind === "ok" && second.days.map((day) => day.date)).toEqual(["2026-11-17"]);
  });

  it("serves the last good plan with its time when the feed fails, and unavailable only without one", async () => {
    const { source, advance } = world([ok, busy]);
    const first = await source.plan("morgenstelle");
    advance(MENSA_MAX_AGE_MS);
    expect(await source.plan("morgenstelle")).toEqual(first);
    expect(first.kind === "ok" && first.fetchedAt).toBe(MONDAY_MS);
    const fresh = world([busy]);
    expect(await fresh.source.plan("morgenstelle")).toEqual({ kind: "unavailable" });
  });

  it("asks the feed nothing for five minutes after a failure, whatever the calls", async () => {
    const { source, urls, advance } = world([busy, () => ({ status: 200, url: "https://www.my-stuwe.de/", headers: {}, body: "<html>Wartung</html>" }), ok]);
    for (let call = 0; call < 20; call++) expect(await source.plan("morgenstelle")).toEqual({ kind: "unavailable" });
    expect(urls).toHaveLength(1);
    advance(MENSA_RETRY_MS);
    expect(await source.plan("morgenstelle")).toEqual({ kind: "unavailable" });
    expect(urls).toHaveLength(2);
    advance(MENSA_RETRY_MS);
    expect((await source.plan("morgenstelle")).kind).toBe("ok");
    expect(urls).toHaveLength(3);
  });

  it("keeps each canteen apart: one failing doesn't hold back another", async () => {
    const { source, urls } = world([busy, ok]);
    expect(await source.plan("wilhelmstrasse")).toEqual({ kind: "unavailable" });
    expect((await source.plan("morgenstelle")).kind).toBe("ok");
    expect(urls.map((url) => url.split("?")[0])).toEqual([
      "https://www.my-stuwe.de/wp-json/mealplans/v1/canteens/611",
      "https://www.my-stuwe.de/wp-json/mealplans/v1/canteens/621",
    ]);
  });

  it("sends one request for calls at once", async () => {
    let release = () => undefined as void;
    const gate = new Promise<void>((resume) => (release = resume));
    const { source, urls } = world([async () => (await gate, ok())]);
    const calls = Array.from({ length: 10 }, () => source.plan("morgenstelle"));
    release();
    const plans = await Promise.all(calls);
    expect(urls).toHaveLength(1);
    expect(plans.every((plan) => plan.kind === "ok")).toBe(true);
  });

  it("answers another canteen busy at once while one is fetched, or with its last plan when it has one, and asks nothing", async () => {
    let release = () => undefined as void;
    const gate = new Promise<void>((resume) => (release = resume));
    const { source, urls, advance } = world([() => ok(undefined, "611"), async () => (await gate, ok()), () => ok(undefined, "724")]);
    const old = await source.plan("wilhelmstrasse");
    expect(old.kind).toBe("ok");
    advance(MENSA_MAX_AGE_MS);
    const fetching = source.plan("morgenstelle");
    expect(await source.plan("cafeteria-morgenstelle")).toEqual({ kind: "busy" });
    expect(await source.plan("wilhelmstrasse")).toEqual(old);
    release();
    expect((await fetching).kind).toBe("ok");
    expect(urls).toHaveLength(2);
    expect((await source.plan("cafeteria-morgenstelle")).kind).toBe("ok");
    expect(urls).toHaveLength(3);
  });

  it("counts a fetch that never settles as running only for runningMs: one cut off with its request holds back no canteen", async () => {
    const { source, urls, advance } = world([() => new Promise<TextResponse>(() => undefined), ok, () => ok(undefined, "611")], 10_000);
    void source.plan("wilhelmstrasse");
    advance(9_999);
    expect(await source.plan("morgenstelle")).toEqual({ kind: "busy" });
    advance(1);
    expect((await source.plan("morgenstelle")).kind).toBe("ok");
    expect((await source.plan("wilhelmstrasse")).kind).toBe("ok");
    expect(urls).toHaveLength(3);
  });
});
