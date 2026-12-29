import type { Clock } from "@studium-autopilot/core";
import { describe, expect, it } from "vitest";
import { fakeSession, routes } from "../http/fakeTransport";
import { canteenOf } from "./canteens";
import { fetchMealPlan, mealPlanUrl } from "./fetch";
import { readMealPlan } from "./read";

// Invented menus in the feed's shape (checked against the live feed on 11.11.2026), with its quirks: marks in brackets with
// spaces and pipes, "[VEG]", a price "-", a code the reader doesn't know, a side line, an entry without a date.
const entry = (fields: Record<string, unknown>) => ({
  id: "1",
  menuLine: "Tagesmenü",
  photo: { thumbnail: "https://www.my-stuwe.de/x.jpg" },
  studentPrice: "3,70",
  guestPrice: "8,35",
  pupilPrice: "8,35",
  menuDate: "2026-11-12",
  menu: ["Gericht"],
  meats: [],
  icons: [],
  filtersInclude: [],
  allergens: [],
  additives: [],
  co2: 400,
  ...fields,
});

const FEED = JSON.stringify({
  "621": {
    canteenId: "621",
    canteen: "Küche Mensa Test",
    menus: [
      entry({ menuLine: "Dessert SB", menu: ["Obstsalat"], studentPrice: "0,85" }),
      entry({
        menuLine: "Tagesmenü vegan",
        menu: ["Linsen-Bolognese [vegan ]", "Vollkornspaghetti"],
        icons: ["vegan"],
        allergens: ["Gl-a", "Sf", "ALK"],
      }),
      entry({
        menuLine: "Tagesmenü",
        menu: ["Gulasch,[S/R]", "Spätzle"],
        meats: ["S", "R"],
        icons: ["S", "R"],
        allergens: ["Ei", "Gl-a", "Gl-d", "ML", "Xy"],
      }),
      entry({
        menuDate: "2026-11-11",
        menuLine: "Angebot des Tages",
        menu: ["Pasta", "Tomatensoße [V]", "Wurstsoße [S|R]"],
        icons: ["V", "S|R"],
        studentPrice: "-",
      }),
      entry({
        menuDate: "2026-11-13",
        menuLine: "Tagesmenü vegan",
        menu: ["Rösti mit Pilzen[VEG] Gurkensalat"],
        icons: ["VEG"],
      }),
      entry({ menuDate: "kein Datum", menu: ["Verloren"] }),
    ],
  },
});

/** The meals of one day of a feed with `entries`. */
function mealsOf(...entries: Record<string, unknown>[]) {
  const read = readMealPlan(JSON.stringify({ "621": { menus: entries } }), "621");
  if (read.kind !== "plan") throw new Error("not read");
  return read.days[0]?.meals ?? [];
}

describe("readMealPlan", () => {
  const plan = readMealPlan(FEED, "621");
  if (plan.kind !== "plan") throw new Error("not read");
  const day = (date: string) => plan.days.find((d) => d.date === date)?.meals ?? [];

  it("groups the menus by day in date order, the meals before the sides, and counts what it couldn't read", () => {
    expect(plan.days.map((d) => d.date)).toEqual(["2026-11-11", "2026-11-12", "2026-11-13"]);
    expect(day("2026-11-12").map((m) => m.line)).toEqual(["Tagesmenü vegan", "Tagesmenü", "Dessert SB"]);
    expect(day("2026-11-12")[2]?.side).toBe(true);
    expect(plan.skipped).toBe(1);
  });

  it("takes the marks out of the parts and keeps what they say", () => {
    const [vegan, goulash] = day("2026-11-12");
    expect(vegan).toMatchObject({
      parts: ["Linsen-Bolognese", "Vollkornspaghetti"],
      vegan: true,
      vegetarian: false,
      meats: [],
    });
    expect(goulash).toMatchObject({ parts: ["Gulasch", "Spätzle"], vegan: false, meats: ["pork", "beef"] });
    expect(day("2026-11-13")[0]).toMatchObject({ parts: ["Rösti mit Pilzen Gurkensalat"], vegan: true });
  });

  it("keeps a meat and a vegetarian choice in one meal, from the parts as from the icons", () => {
    expect(day("2026-11-11")[0]).toMatchObject({
      parts: ["Pasta", "Tomatensoße", "Wurstsoße"],
      vegetarian: true,
      meats: ["pork", "beef"],
    });
  });

  it("reads allergens as their groups in the law's order, alcohol apart, and shows an unknown code as it is", () => {
    const [vegan, goulash] = day("2026-11-12");
    expect(vegan).toMatchObject({ allergens: ["gluten", "sulphites"], alcohol: true, otherAllergens: [] });
    expect(goulash).toMatchObject({ allergens: ["gluten", "egg", "milk"], otherAllergens: ["Xy"], alcohol: false });
  });

  it("names the grain and the nut behind a sub-code, and keeps a sub-code it doesn't know beside its group", () => {
    const [meal] = mealsOf(entry({ allergens: ["Gl-d", "Gl-a", "Nu-d", "Nu-z"] }));
    expect(meal).toMatchObject({
      allergens: ["gluten", "nuts"],
      allergenKinds: ["wheat", "oats", "cashew"],
      otherAllergens: ["Nu-z"],
    });
  });

  it("reads the additives by their numbers and keeps an unknown one", () => {
    const [meal] = mealsOf(entry({ additives: ["11", "4", "4", "12"] }));
    expect(meal).toMatchObject({ additives: [4, 11], otherAdditives: ["12"] });
  });

  it("reads the guests' price, the CO₂ of a portion and the kitchen's labels", () => {
    const [meal, bare] = mealsOf(
      entry({ icons: ["top", "V", "mensaVital", "bio"] }),
      entry({ guestPrice: "-", co2: null, menu: ["Anderes"] }),
    );
    expect(meal).toMatchObject({
      guestPrice: 835,
      co2: 400,
      labels: ["recommended", "organic", "mensaVital"],
      vegetarian: true,
    });
    expect(bare).toMatchObject({ guestPrice: null, co2: null, labels: [] });
  });

  it("keeps which part is meat and which vegetarian where a meal offers both, and nothing where one mark holds for all", () => {
    const [both, one] = mealsOf(
      entry({ menu: ["Penne mit Bolognese [R] oder Tomatensoße [V]", "Reibekäse"] }),
      entry({ menu: ["Chili sin Carne [vegan]", "Reis"] }),
    );
    expect(both?.choices).toEqual(["Penne mit Bolognese [R] oder Tomatensoße [V]", "Reibekäse"]);
    expect(one?.choices).toBeNull();
  });

  it("doesn't take a kitchen's label beside the diet for a second choice", () => {
    const choices = (...menu: string[]) => {
      const read = readMealPlan(JSON.stringify({ "621": { menus: [entry({ menu })] } }), "621");
      return read.kind === "plan" ? read.days[0]?.meals[0]?.choices : undefined;
    };
    expect(choices("Gratin [V] [bio]")).toBeNull();
    expect(choices("Gulasch [S/R]", "Soße [R|S]")).toBeNull();
    expect(choices("Bolognese [R]", "Tomatensoße [V] [bio]")).toEqual(["Bolognese [R]", "Tomatensoße [V] [bio]"]);
  });

  it("lists two long unknown codes that cut to the same text once", () => {
    const feed = JSON.stringify({
      "621": {
        canteenId: "621",
        canteen: "Küche",
        menus: [entry({ allergens: ["Unbekannt-Code-A", "Unbekannt-Code-B"] })],
      },
    });
    const read = readMealPlan(feed, "621");
    if (read.kind !== "plan") throw new Error("not read");
    expect(read.days[0]?.meals[0]?.otherAllergens).toHaveLength(1);
  });

  it("reads the student price in cents, and no price as null", () => {
    expect(day("2026-11-12").map((m) => m.studentPrice)).toEqual([370, 370, 85]);
    expect(day("2026-11-11")[0]?.studentPrice).toBeNull();
  });

  it("shows a meal the feed lists twice word for word once, and two meals that differ in anything both", () => {
    const twice = entry({
      id: "7",
      menuLine: "Tagesmenü",
      menu: ["Putengeschnetzeltes", "Spätzle"],
      meats: ["G"],
      icons: ["G"],
    });
    const feed = JSON.stringify({
      "621": {
        menus: [
          twice,
          { ...twice, id: "8" },
          { ...twice, id: "9", studentPrice: "4,10" },
          { ...twice, id: "10", menuDate: "2026-11-13" },
        ],
      },
    });
    const read = readMealPlan(feed, "621");
    if (read.kind !== "plan") throw new Error("not read");
    expect(read.days.map((d) => d.meals.map((m) => m.studentPrice))).toEqual([[370, 410], [370]]);
  });

  it("reads an empty list as a canteen without a plan", () => {
    expect(readMealPlan("[]", "623")).toEqual({ kind: "plan", days: [], skipped: 0 });
    expect(readMealPlan(JSON.stringify({ "623": { menus: [] } }), "623")).toEqual({
      kind: "plan",
      days: [],
      skipped: 0,
    });
  });

  it("never reads another shape as an empty plan", () => {
    expect(readMealPlan("<html>Wartung</html>", "621")).toEqual({ kind: "unrecognised" });
    expect(readMealPlan(JSON.stringify({ "611": { menus: [] } }), "621")).toEqual({ kind: "unrecognised" });
    expect(readMealPlan(JSON.stringify({ "621": { menus: [{ date: "2026-11-12", name: "Neu" }] } }), "621")).toEqual({
      kind: "unrecognised",
    });
    expect(readMealPlan('[{"a":1}]', "621")).toEqual({ kind: "unrecognised" });
  });
});

describe("fetchMealPlan", () => {
  const clock: Clock = { now: () => Date.UTC(2026, 10, 12, 10, 0) };
  const canteen = canteenOf("morgenstelle")!;
  const feedPath = "GET www.my-stuwe.de/wp-json/mealplans/v1/canteens/621";

  it("asks for a new URL every minute, so the year-long cache header can't serve an old plan", () => {
    expect(mealPlanUrl(canteen, clock.now())).toBe(
      `https://www.my-stuwe.de/wp-json/mealplans/v1/canteens/621?lang=de&t=${Math.floor(clock.now() / 60_000)}`,
    );
  });

  it("reads the plan through a mensa session", async () => {
    const { session } = fakeSession(
      routes({
        [feedPath]: { status: 200, headers: { "content-type": "application/json; charset=UTF-8" }, body: FEED },
      }),
      "mensa",
    );
    const result = await fetchMealPlan(session, canteen, clock);
    expect(result.kind === "plan" && result.days.length).toBe(3);
  });

  it("says unavailable for an error status and unrecognised for an answer from another host", async () => {
    const busy = fakeSession(routes({ [feedPath]: { status: 503, body: "" } }), "mensa");
    expect(await fetchMealPlan(busy.session, canteen, clock)).toEqual({ kind: "unavailable", status: 503 });
    const moved = fakeSession(
      routes({ [feedPath]: { status: 302, headers: { location: "https://example.org/" } } }),
      "mensa",
    );
    expect(await fetchMealPlan(moved.session, canteen, clock)).toEqual({ kind: "unrecognised" });
  });

  it("says offline when the connection fails", async () => {
    const { session } = fakeSession(() => {
      throw new Error("offline");
    }, "mensa");
    expect(await fetchMealPlan(session, canteen, clock)).toEqual({ kind: "offline" });
  });

  it("refuses a session of another service", async () => {
    const { session } = fakeSession(routes({}), "ilias");
    await expect(fetchMealPlan(session, canteen, clock)).rejects.toThrow("mensa session");
  });
});
