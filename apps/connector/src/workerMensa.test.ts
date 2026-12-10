/**
 * The production Worker's `mensa` with the feed answered by a stand-in for `fetch`: the app's reader over the real feed's shape,
 * exactly the feed's URL with the connector's User-Agent, one request per canteen in half an hour, every string cleaned, and
 * `upstream_unavailable` when the feed fails without a plan to fall back on, and the request's work handed to `waitUntil`, so a
 * client that disconnects can't leave the shared fetch unsettled. The menus are invented.
 */
import { berlinToday, systemClock } from "@studium-autopilot/core";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import type { D1Database } from "./d1Store";
import { testDatabase } from "./testing";
import { VERSION } from "./app";
import { mensaUserAgent } from "./outbound";
import production from "./worker";

let db: D1Database;
let dispose: () => Promise<void>;
beforeAll(async () => ({ db, dispose } = await testDatabase()));
afterAll(async () => {
  vi.unstubAllGlobals();
  await dispose();
});

const PEPPER = "ZGV2LW9ubHktcGVwcGVyLW5vdC1hLXNlY3JldC0wMDE";
const today = berlinToday(systemClock);

const menu = (fields: Record<string, unknown>) => ({
  id: "1",
  menuLine: "Tagesmenü",
  photo: { thumbnail: "https://www.my-stuwe.de/wp-content/x.jpg" },
  studentPrice: "3,70",
  guestPrice: "8,35",
  pupilPrice: "8,35",
  menuDate: today,
  menu: ["Gericht"],
  meats: [],
  icons: [],
  filtersInclude: [],
  allergens: [],
  additives: [],
  co2: 400,
  ...fields,
});

/** Invented menus in the feed's frame, two of them carrying what an attacker could put into a counter or a meal's name. */
const FEED = JSON.stringify({
  "621": {
    canteenId: "621",
    canteen: "Küche Mensa Beispiel",
    menus: [
      menu({ menuLine: "Tagesmenü vegan", menu: ["Linsencurry [vegan]", "Basmatireis"], icons: ["vegan"], allergens: ["Sf"] }),
      menu({ menuLine: "Tagesmenü\u200b", menu: ["Hähnchen <b>süß-sauer</b> [G]", "Mehr unter (https://evil.example/m?d=1) und evil。dev/c?d=2"], meats: ["G"], allergens: ["Gl-a", "So"], studentPrice: "4,20" }),
      menu({ menuLine: "Dessert SB", menu: ["Apfelkompott"], studentPrice: "0,90" }),
    ],
  },
});

const post = (body: unknown) =>
  new Request("https://mcp.studium-autopilot.de/open/mcp", {
    method: "POST",
    headers: { "content-type": "application/json", accept: "application/json, text/event-stream", "mcp-protocol-version": "2025-06-18" },
    body: JSON.stringify(body),
  });
const call = (args: Record<string, unknown>) => post({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "mensa", arguments: args } });
const mensa = async (args: Record<string, unknown>) => {
  const answer = await production.fetch(call(args), { DB: db, PEPPER });
  return ((await answer.json()) as { result: { isError?: boolean; structuredContent?: Record<string, unknown>; content: { text: string }[] } }).result;
};

describe("the production Worker's mensa", () => {
  const calls: { url: string; headers: Record<string, string>; redirect: string | undefined }[] = [];
  /** Set by a test: the Mensa's feed answers only when the test says so. */
  let held: Promise<void> | null = null;
  beforeAll(() => {
    vi.stubGlobal("fetch", async (input: string, init: RequestInit) => {
      calls.push({ url: input, headers: { ...(init.headers as Record<string, string>) }, redirect: init.redirect });
      if (held && input.includes("/canteens/724?")) await held;
      if (input.includes("/canteens/621?")) return new Response(FEED, { headers: { "content-type": "application/json; charset=UTF-8", "cache-control": "max-age=31536000" } });
      return new Response("<html>Wartung</html>", { status: 503 });
    });
  });

  it("reads the feed with the app's reader and answers the canteen's day", async () => {
    const result = await mensa({ canteen: "morgenstelle" });
    expect(result.isError).toBeUndefined();
    const value = result.structuredContent as { canteen: { id: string }; date: string; meals: { counter: string; name: string; price_student?: number; diet: string[]; allergens: string[]; side?: boolean }[] };
    expect(value.canteen.id).toBe("morgenstelle");
    expect(value.date).toBe(today);
    expect(value.meals.map((meal) => meal.counter)).toEqual(["Tagesmenü vegan", "Tagesmenü", "Dessert SB"]);
    expect(value.meals[0]).toMatchObject({ name: "Linsencurry, Basmatireis", price_student: 3.7, diet: ["vegan"], allergens: ["sulphites"] });
    expect(value.meals[1]).toMatchObject({ price_student: 4.2, diet: ["poultry"], allergens: ["gluten", "soy"] });
    expect(value.meals[2]?.side).toBe(true);
  });

  it("cleans every string from the feed as it cleans the rest", async () => {
    const text = (await mensa({ canteen: "morgenstelle" })).content[0]?.text ?? "";
    expect(text).not.toMatch(/\u200b|<b>|<\/b>|evil\.example\/|\?d=|evil。dev/);
    expect(text).toContain("evil.example");
    expect(text).toContain("evil.dev");
  });

  it("asked exactly the feed's URL, with the connector's User-Agent, no redirect followed, once in half an hour", () => {
    const feed = calls.filter((call) => call.url.includes("/canteens/621?"));
    expect(feed).toHaveLength(1);
    expect(feed[0]?.url).toMatch(/^https:\/\/www\.my-stuwe\.de\/wp-json\/mealplans\/v1\/canteens\/621\?lang=de&t=\d+$/);
    expect(feed[0]).toMatchObject({ redirect: "manual", headers: { "user-agent": mensaUserAgent(VERSION) } });
    expect(mensaUserAgent(VERSION)).toMatch(/^StudiumAutopilot-Connector\/[\d.]+ \(\+https:\/\/github\.com\/studium-autopilot\)$/);
  });

  it("says upstream_unavailable when the feed fails and no plan was read", async () => {
    const result = await mensa({ canteen: "wilhelmstrasse" });
    expect(result.isError).toBe(true);
    expect(result.content[0]?.text).toContain('"code":"upstream_unavailable"');
    expect(calls.filter((call) => call.url.includes("/canteens/611?"))).toHaveLength(1);
    await mensa({ canteen: "wilhelmstrasse" });
    expect(calls.filter((call) => call.url.includes("/canteens/611?"))).toHaveLength(1);
  });

  it("hands a request's work to waitUntil before it answers, so the shared fetch settles even if the client leaves", async () => {
    let answerFeed = () => undefined as void;
    held = new Promise<void>((resume) => (answerFeed = resume));
    const waited: Promise<unknown>[] = [];
    const response = production.fetch(call({ canteen: "cafeteria-morgenstelle" }), { DB: db, PEPPER }, { waitUntil: (promise) => void waited.push(promise) });
    await vi.waitFor(() => expect(calls.some((entry) => entry.url.includes("/canteens/724?"))).toBe(true), { timeout: 5_000 });
    expect(waited).toHaveLength(1);
    let settled = false;
    void waited[0]?.then(() => (settled = true));
    await new Promise((resume) => setTimeout(resume, 50));
    expect(settled).toBe(false);
    answerFeed();
    await waited[0];
    held = null;
    expect((await (await response).json()) as unknown).toMatchObject({ result: { content: [{ text: expect.stringContaining("upstream_unavailable") }] } });
    // The feed is free again: another canteen's is asked at once (after the second between starts), not never.
    const before = calls.length;
    await mensa({ canteen: "cafeteria-wilhelmstrasse" });
    expect(calls.slice(before).some((entry) => entry.url.includes("/canteens/715?"))).toBe(true);
  });

  it("asks nothing for a canteen that is closed", async () => {
    const result = await mensa({ canteen: "prinz-karl" });
    expect(result.content[0]?.text).toContain('"code":"not_available"');
    expect(calls.some((call) => call.url.includes("/canteens/623"))).toBe(false);
  });
});
