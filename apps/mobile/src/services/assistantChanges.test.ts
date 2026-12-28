/** Rückgängig for changes applied one after the other, whatever the device's clock did in between. */
import type { CardsChange } from "@studium-autopilot/connector/client";
import { afterEach, describe, expect, it } from "vitest";
import { applyPlanChange, undoAssistantChanges } from "./assistantChanges";
import { closeDevices, mathe, MINUTE, NOON } from "./testing/cardsDevice";

afterEach(closeDevices);

describe("Rückgängig for an assistant's changes", () => {
  it("goes from the newest to the oldest also when the clock was set back between them", async () => {
    const m = await mathe();
    const a = await m.id("A");
    const apply = (id: string, sent: number, cards: CardsChange) =>
      applyPlanChange(m.rt, { id, sent, from: null, change: { v: 1, cards }, late: false }, (stored) => stored);
    m.later(120 * MINUTE);
    await apply("first", NOON, m.change({ notes: [[a, "basic", "A", "eins", null]] }));
    m.later(-118 * MINUTE);
    await apply("second", NOON + MINUTE, m.change({ notes: [[a, "basic", "A", "zwei", null]] }));
    expect(await m.cards()).toEqual(["A=zwei", "B=b", "C=c"]);
    expect(m.rt.device.assistantChanges.map((one) => one.id)).toEqual(["second", "first"]);
    await undoAssistantChanges(m.rt);
    expect(await m.cards()).toEqual(["A=a", "B=b", "C=c"]);
  });
});
