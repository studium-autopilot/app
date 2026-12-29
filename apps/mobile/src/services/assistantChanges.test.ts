/** Rückgängig for changes applied one after the other, whatever the device's clock did in between. */
import type { CardsChange } from "@studium-autopilot/connector/client";
import { afterEach, describe, expect, it } from "vitest";
import { shownChanges } from "../state/assistantChanges";
import { applyPlanChange, undoAssistantChanges } from "./assistantChanges";
import { closeDevices, mathe, MINUTE, NOON } from "./testing/cardsDevice";

afterEach(closeDevices);

const DAY = 24 * 60 * MINUTE;

/** Card A rewritten twice, the clock set back by `ahead` in between. */
async function twice(ahead: number) {
  const m = await mathe();
  const a = await m.id("A");
  const apply = (id: string, sent: number, cards: CardsChange) =>
    applyPlanChange(m.rt, { id, sent, from: null, change: { v: 1, cards }, late: false }, (stored) => stored);
  m.later(ahead + 2 * MINUTE);
  await apply("first", NOON, m.change({ notes: [[a, "basic", "A", "eins", null]] }));
  m.later(-ahead);
  await apply("second", NOON + MINUTE, m.change({ notes: [[a, "basic", "A", "zwei", null]] }));
  return m;
}

describe("Rückgängig for an assistant's changes", () => {
  it("goes from the newest to the oldest also when the clock was set back between them", async () => {
    const m = await twice(118 * MINUTE);
    expect(await m.cards()).toEqual(["A=zwei", "B=b", "C=c"]);
    expect(m.rt.device.assistantChanges.map((one) => one.id)).toEqual(["second", "first"]);
    await undoAssistantChanges(m.rt);
    expect(await m.cards()).toEqual(["A=a", "B=b", "C=c"]);
  });

  it("ends 7 days after a change was applied, also when the one before it came on a clock days ahead", async () => {
    const m = await twice(30 * DAY);
    const shown = (at: number) => shownChanges(m.rt.device.assistantChanges, at).map((one) => one.id);
    expect(shown(NOON + 7 * DAY)).toEqual(["second", "first"]);
    expect(shown(NOON + 8 * DAY)).not.toContain("second");
  });
});
