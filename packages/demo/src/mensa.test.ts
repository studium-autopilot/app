import { CANTEENS, canteenOf, createSession, fetchMealPlan } from "@studium-autopilot/uni";
import { describe, expect, it } from "vitest";
import { MONDAY } from "./testing";
import type { MensaScenario } from "./scenario";
import { createDemoTransport } from "./transport";

const session = (mensa?: MensaScenario) =>
  createSession({
    service: "mensa",
    transport: createDemoTransport({ clock: MONDAY, ...(mensa ? { mensa } : {}) }),
    throttle: { acquire: async () => () => undefined },
    userAgent: "test",
  });

describe("demo Mensa", () => {
  it("serves this week's and next week's weekdays through the real reader", async () => {
    const result = await fetchMealPlan(session(), canteenOf("morgenstelle")!, MONDAY);
    if (result.kind !== "plan") throw new Error(result.kind);
    expect(result.days).toHaveLength(10);
    expect(result.skipped).toBe(0);
    expect(result.days[0]?.meals.map((m) => m.line)).toEqual(["Tagesmenü vegan", "Tagesmenü", "Pasta", "Salat-/ Gemüsebuffet 100g", "Beilagen SB", "Dessert vorport."]);
    // The pasta with two sauces is beef and also vegetarian, as such meals are on the real plan.
    expect(result.days[0]?.meals[2]).toMatchObject({ meats: ["beef"], vegetarian: true, studentPrice: 320 });
  });

  it("answers every canteen of the app, the closed one without a plan", async () => {
    for (const canteen of CANTEENS) {
      const result = await fetchMealPlan(session(), canteen, MONDAY);
      expect(result.kind).toBe("plan");
      if (result.kind === "plan") expect(result.days.length > 0).toBe(canteen.id !== "prinz-karl");
    }
  });

  // The web harness's `saMensa` (docs/demo.md › Scenarios), through the real reader.
  it("fails as the scenario says: 503, a page that isn't the feed, two entries without a date", async () => {
    const morgenstelle = canteenOf("morgenstelle")!;
    expect(await fetchMealPlan(session("down"), morgenstelle, MONDAY)).toEqual({ kind: "unavailable", status: 503 });
    expect(await fetchMealPlan(session("broken"), morgenstelle, MONDAY)).toEqual({ kind: "unrecognised" });
    const partial = await fetchMealPlan(session("partial"), morgenstelle, MONDAY);
    if (partial.kind !== "plan") throw new Error(partial.kind);
    expect(partial.skipped).toBe(2);
    expect(partial.days).toHaveLength(10);
  });
});
