import { expect, it } from "vitest";
import { MEAL_PLAN_READER, MENSA_DEFAULTS, storedMensa, type MensaValues } from "./mensaValues";

const plan = (reader?: number) => ({ days: [], skipped: 0, fetchedAt: 1, checkedAt: 1, problem: null, reader });

it("keeps the canteen an older app stored and drops its plan, which lacks prices and additives", () => {
  const old = { canteen: "wilhelmstrasse", plans: { wilhelmstrasse: plan() } } as unknown as Partial<MensaValues>;
  expect(storedMensa(old)).toEqual({ ...MENSA_DEFAULTS, canteen: "wilhelmstrasse" });
});

it("keeps this reader's plan and fills in a preference stored before another was added", () => {
  const stored = {
    plans: { morgenstelle: plan(MEAL_PLAN_READER) },
    prefs: { diet: "vegan" },
  } as unknown as Partial<MensaValues>;
  expect(storedMensa(stored)).toMatchObject({
    plans: { morgenstelle: { reader: MEAL_PLAN_READER } },
    prefs: { diet: "vegan", price: "student", without: [] },
  });
});
