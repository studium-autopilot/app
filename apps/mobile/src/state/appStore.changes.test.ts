import { afterEach, describe, expect, it } from "vitest";
import type { Clock } from "@studium-autopilot/core";
import { createTestEnvironment, type TestEnvironment } from "../services/testing/nodeDeps";
import { createAppStore, type AppStoreHandle } from "./appStore";

/** Monday 9 November 2026, 10:00 in Berlin: the demo's shown week is this one. */
const T0 = Date.UTC(2026, 10, 9, 9, 0);
const HOUR = 3_600_000;

const stores: AppStoreHandle[] = [];
afterEach(async () => {
  while (stores.length) await stores.pop()?.close();
});

function open(env: TestEnvironment, clock: Clock): AppStoreHandle {
  const store = createAppStore({ ...env.deps(clock), autoRefresh: false });
  stores.push(store);
  return store;
}

async function demo(env: TestEnvironment, before?: (store: AppStoreHandle) => Promise<void>): Promise<AppStoreHandle> {
  await env.notifications.notifier.request();
  const store = open(env, { now: () => T0 });
  await store.ready;
  await before?.(store);
  await store.actions.saveUniLogin("demo", "x");
  await store.actions.refresh();
  return store;
}

const changeNotifications = (env: TestEnvironment) =>
  env.notifications.presented.filter((n) => n.title === "Stundenplan geändert" || n.title.includes("in ILIAS"));

describe("Änderungen", () => {
  it("tells a fresh demo's cancelled and moved lectures and its ILIAS edits once, with codes only", async () => {
    const env = createTestEnvironment();
    const store = await demo(env);
    const snapshot = store.getSnapshot();
    expect(snapshot.connections.refreshRuns[0]).toMatchObject({ problem: null, failure: null });
    expect(snapshot.timetableChanges.map((c) => [c.kind, c.moduleCode, c.date])).toEqual([
      ["cancelled", "B180", "2026-11-10"],
      ["moved", "E230", "2026-11-11"],
    ]);
    expect(snapshot.documents.changes.length).toBeGreaterThan(0);
    expect(changeNotifications(env)).toEqual([
      { title: "Stundenplan geändert", body: "B180 Vorlesung fällt morgen aus\nE230 Vorlesung am Mi 11.11.: Raum geändert" },
      { title: "Änderungen in ILIAS", body: "S100: Kursseite und 1 weitere Änderung" },
    ]);
    for (const n of changeNotifications(env)) expect(`${n.title} ${n.body}`).not.toMatch(/Hörsaal|Jahresabschluss|Macroeconomics|Mathematische/);

    // The next refresh, also after a restart, finds nothing new and tells nothing again; the changes wait until seen.
    await store.close();
    stores.splice(stores.indexOf(store), 1);
    const again = open(env, { now: () => T0 + HOUR });
    await again.ready;
    await again.actions.refresh();
    expect(changeNotifications(env)).toHaveLength(2);
    expect(again.getSnapshot().timetableChanges).toHaveLength(2);
    await again.actions.markTimetableChangesSeen(again.getSnapshot().timetableChanges.map((c) => c.id));
    expect(again.getSnapshot().timetableChanges).toEqual([]);
  });

  it("rings a change found while notifications weren't allowed at the next refresh once they are, and only then", async () => {
    const env = createTestEnvironment();
    let now = T0;
    const store = open(env, { now: () => now });
    await store.ready;
    // Demo mode never asks on its own: the permission stays undetermined.
    await store.actions.saveUniLogin("demo", "x");
    await store.actions.refresh();
    expect(changeNotifications(env)).toEqual([]);
    expect(store.getSnapshot().timetableChanges).toHaveLength(2);
    await env.notifications.notifier.request();
    now += HOUR;
    await store.actions.refresh();
    now += HOUR;
    await store.actions.refresh();
    expect(changeNotifications(env)).toEqual([{ title: "Stundenplan geändert", body: "B180 Vorlesung fällt morgen aus\nE230 Vorlesung am Mi 11.11.: Raum geändert" }]);
  });

  it("keeps quiet behind its switches, and still lists what changed", async () => {
    const env = createTestEnvironment();
    const store = await demo(env, async (s) => {
      await s.actions.setChangeNotifications("timetable", false);
      await s.actions.setChangeNotifications("ilias", false);
    });
    expect(store.getSnapshot().settings.changeNotifications).toEqual({ timetable: false, ilias: false, documents: true });
    expect(changeNotifications(env)).toEqual([]);
    expect(store.getSnapshot().timetableChanges).toHaveLength(2);
  });

  it("forgets the open changes when the demo ends", async () => {
    const env = createTestEnvironment();
    const store = await demo(env);
    await store.actions.removeUniLogin();
    expect(store.getSnapshot().timetableChanges).toEqual([]);
  });
});
