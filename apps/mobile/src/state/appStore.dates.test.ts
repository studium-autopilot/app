import { afterEach, describe, expect, it } from "vitest";
import type { Clock, WidgetSnapshot } from "@studium-autopilot/core";
import { createTestEnvironment } from "../services/testing/nodeDeps";
import { createAppStore, type AppStoreHandle } from "./appStore";

const MONDAY: Clock = { now: () => Date.UTC(2026, 10, 9, 9, 0) };

const stores: AppStoreHandle[] = [];
afterEach(async () => {
  while (stores.length) await stores.pop()?.close();
});

describe("changes to dates", () => {
  it("take a ticked or hidden deadline off the reminders and widgets at once, not at the next refresh", async () => {
    const env = createTestEnvironment();
    await env.notifications.notifier.request();
    const widgets: WidgetSnapshot[] = [];
    const store = createAppStore({ ...env.deps(MONDAY), widgets: (snapshot) => void widgets.push(snapshot), autoRefresh: false });
    stores.push(store);
    await store.actions.saveUniLogin("demo", "demo");
    await store.actions.refresh();

    const eventOf = (id: string) => id.split("|")[1] ?? "";
    const reminded = () => new Set(env.notifications.scheduled.map((n) => eventOf(n.id)));
    const deadlines = env.notifications.scheduled.filter((n) => n.id.startsWith("deadline-")).map((n) => eventOf(n.id));
    const [ticked, hidden] = [...new Set(deadlines)];
    if (!ticked || !hidden) throw new Error("the demo has fewer than two deadlines that ring");

    const written = widgets.length;
    await store.actions.setEventState(ticked, { done: true });
    expect(reminded().has(ticked)).toBe(false);
    expect(widgets.length).toBe(written + 1);
    await store.actions.setEventState(hidden, { hidden: true });
    expect(reminded().has(hidden)).toBe(false);
    expect(reminded().size).toBeGreaterThan(0);
  });

  it("keep hidden topics and followed groups after a restart (2.10: the calendar's filter reset on every visit)", async () => {
    const env = createTestEnvironment();
    const first = createAppStore({ ...env.deps(MONDAY), autoRefresh: false });
    stores.push(first);
    await first.ready;
    await first.actions.hideTopic("career", true);
    await first.actions.followGroup("career-service", true);
    await first.actions.followGroup("fachschaft", false);
    await first.close();
    stores.splice(stores.indexOf(first), 1);

    const again = createAppStore({ ...env.deps(MONDAY), autoRefresh: false });
    stores.push(again);
    await again.ready;
    const { interests } = again.getSnapshot();
    expect([...interests.hiddenTopics]).toEqual(["career"]);
    expect([...interests.followedGroups].sort()).toEqual(["career-service", "fachbereich", "pruefungsamt", "universitaet"]);
  });

  it("put the student's ILIAS tutorial group into the week, and none of the course's other groups", async () => {
    const env = createTestEnvironment();
    const store = createAppStore({ ...env.deps(MONDAY), autoRefresh: false });
    stores.push(store);
    await store.actions.saveUniLogin("demo", "demo");
    await store.actions.refresh();
    const { timetable } = store.getSnapshot();
    const s100 = timetable.series.filter((s) => s.moduleCode === "S100" && s.kind === "tutorial");
    expect(s100).toHaveLength(1);
    expect(s100[0]).toMatchObject({ source: "central", myGroup: "ilias", group: "2" });
    expect(timetable.sessions.some((session) => session.seriesId === s100[0]?.id)).toBe(true);
  });
});
