import { addDays, toBerlin, type Clock, type WidgetSnapshot } from "@studium-autopilot/core";
import { afterEach, describe, expect, it } from "vitest";
import { createTestEnvironment } from "../services/testing/nodeDeps";
import type { WidgetLearning } from "../services/widgetLearning";
import { createAppStore, type AppStoreHandle } from "./appStore";

// Monday 9 November 2026, 10:00 in Berlin.
const MONDAY: Clock = { now: () => Date.UTC(2026, 10, 9, 9, 0) };

const stores: AppStoreHandle[] = [];
afterEach(async () => {
  while (stores.length) await stores.pop()?.close();
});

describe("widgets", () => {
  it("get a week of study plan and cards due, today's as Heute shows them, and a new write when the app goes to the background", async () => {
    const env = createTestEnvironment();
    const writes: { snapshot: WidgetSnapshot; learning: WidgetLearning }[] = [];
    const store = createAppStore({ ...env.deps(MONDAY), widgets: (snapshot, learning) => void writes.push({ snapshot, learning }), autoRefresh: false });
    stores.push(store);
    await store.actions.saveUniLogin("demo", "demo");
    const deckId = await store.actions.addDeck({ title: "Statistik", moduleCode: "S110" });
    await (await store.actions.previewImport(deckId, "Mittelwert :: Summe durch n\n\nMedian :: der mittlere Wert")).apply();
    await store.actions.refresh();

    const { learning } = writes.at(-1)!;
    const snapshot = store.getSnapshot();
    const due = snapshot.learning.due.new + snapshot.learning.due.review + snapshot.learning.due.learning;
    expect(due).toBeGreaterThan(0);
    expect(learning.plan.map((day) => day.date)).toEqual(Array.from({ length: 8 }, (_, i) => addDays("2026-11-09", i)));
    expect(learning.plan[0]).toEqual({ date: "2026-11-09", today: snapshot.plan.today.map((pick) => ({ minutes: pick.minutes })), spent: snapshot.plan.spent });
    expect(learning.cards[0]).toEqual({ from: MONDAY.now(), count: due });
    // Each later learning day from 4:00.
    expect(learning.cards.slice(1).map((entry) => toBerlin(entry.from))).toEqual(Array.from({ length: 7 }, (_, i) => ({ date: addDays("2026-11-09", i + 1), minute: 240 })));

    const session = await store.actions.startLearning({});
    await session.answer(4, 2000);
    const written = writes.length;
    await store.background();
    expect(writes.length).toBe(written + 1);
    expect(writes.at(-1)?.learning.cards[0]?.count).toBe(due - 1);
  });

  it("change to the colour set chosen in Einstellungen at once, and the choice is there after a restart", async () => {
    const env = createTestEnvironment();
    const sets: string[] = [];
    const deps = { ...env.deps(MONDAY), widgets: (_snapshot: WidgetSnapshot, _learning: WidgetLearning, colourSet: string) => void sets.push(colourSet), autoRefresh: false };
    const first = createAppStore(deps);
    await first.actions.saveUniLogin("demo", "demo");
    await first.actions.refresh();
    expect(first.getSnapshot().settings.colourSet).toBe("obsidian");
    expect(sets.at(-1)).toBe("obsidian");

    // The widgets carry their colours in their timeline: one new write, without waiting for a refresh.
    const written = sets.length;
    await first.actions.setColourSet("app");
    expect(first.getSnapshot().settings.colourSet).toBe("app");
    expect(sets.slice(written)).toEqual(["app"]);
    await first.close();

    const again = createAppStore(deps);
    stores.push(again);
    await again.ready;
    expect(again.getSnapshot().settings.colourSet).toBe("app");
    await again.actions.setColourSet("obsidian");
    expect([again.getSnapshot().settings.colourSet, sets.at(-1)]).toEqual(["obsidian", "obsidian"]);
  });
});
