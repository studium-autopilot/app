import { afterEach, describe, expect, it } from "vitest";
import { entriesBetween, type Clock } from "@studium-autopilot/core";
import { createTestEnvironment, type TestEnvironment } from "../services/testing/nodeDeps";
import { createAppStore, type AppStoreHandle } from "./appStore";
import type { FileRow, FolderContents } from "./documents";
import type { AppSnapshot } from "./store";
import { until } from "./testing/until";

/** Monday 9 November 2026, 10:00 in Berlin: a lecture week of the winter semester. */
const MONDAY: Clock = { now: () => Date.UTC(2026, 10, 9, 9, 0) };

function allFiles(snapshot: AppSnapshot): FileRow[] {
  const files: FileRow[] = [];
  const visit = (contents: FolderContents | null) => {
    if (!contents) return;
    files.push(...contents.files);
    contents.folders.forEach((folder) => visit(snapshot.documents.folder(folder.id)));
  };
  snapshot.documents.modules.forEach((module) => visit(snapshot.documents.folder(module.id)));
  return files;
}

const stores: AppStoreHandle[] = [];
afterEach(async () => {
  while (stores.length) await stores.pop()?.close();
});

function open(env: TestEnvironment): AppStoreHandle {
  const store = createAppStore(env.deps(MONDAY));
  stores.push(store);
  return store;
}

describe("createAppStore on node:sqlite in demo mode", () => {
  it("signs in to the demo, refreshes, learns, and restores everything after a restart", async () => {
    const env = createTestEnvironment();
    const store = open(env);
    expect(store.getSnapshot().ready).toBe(false);
    await store.ready;
    const first = store.getSnapshot();
    expect(first).toMatchObject({ ready: true, onboarded: false, demo: false });
    expect(store.getSnapshot()).toBe(first);

    // 1. First start via the demo login.
    expect(await store.actions.account.saveUniLogin(" Demo ", "egal")).toBe("demo");
    expect(store.getSnapshot()).toMatchObject({ onboarded: true, demo: true });

    // 2. Refresh (joins the refresh the login started).
    await store.actions.account.refresh();
    const snap = store.getSnapshot();
    expect(snap.connections.refresh).toMatchObject({ running: false, problem: null });
    expect(snap.connections.uniLogin).toMatchObject({ state: "verified", userName: "demo" });
    expect(snap.connections.central.state).toBe("current");
    expect(store.getSnapshot()).toBe(snap);

    // 3a. Events from all three sources, sessions this week.
    const sources = new Set(snap.study.events.map((e) => e.source));
    expect(sources).toEqual(new Set(["central", "ilias", "own"]));
    const week = entriesBetween(snap.timetable, "2026-11-09", "2026-11-15");
    expect(week.length).toBeGreaterThan(5);
    expect(week.some((entry) => entry.series.source === "alma")).toBe(true);
    expect(snap.todos.length).toBe(5);

    // Decks with cards for today, study plans, "Heute".
    expect(snap.learning.decks.map((d) => d.deck.id).sort()).toEqual(["demo-deck-b180", "demo-deck-s100"]);
    expect(snap.learning.decks.every((d) => d.cardCount > 0 && d.newCount + d.dueCount > 0)).toBe(true);
    const newBefore = snap.learning.due.new;
    expect(newBefore).toBeGreaterThan(0);
    expect(snap.plan.modules.length).toBeGreaterThan(0);
    expect(snap.plan.today.length).toBeGreaterThan(0);

    // 3b. Documents: module folders, files, and the B180 slides as "neue Fassung · S. 2–3".
    expect(snap.documents.modules.length).toBeGreaterThan(3);
    const files = allFiles(snap);
    expect(files.length).toBeGreaterThan(20);
    expect(files.every((f) => f.state !== "remote" || f.uri === null)).toBe(true);
    const versioned = files.filter((f) => f.newVersion !== null);
    expect(versioned).toHaveLength(1);
    expect(versioned[0]).toMatchObject({ moduleCode: "B180", newVersion: { changedPages: [[2, 3]] } });
    expect(snap.documents.newFiles.some((f) => f.id === versioned[0]?.id)).toBe(true);
    expect(files.some((f) => f.state === "seen")).toBe(true);
    // "Neu und geändert": S100's course page got a room change and a new web link with the second sync; marked seen, they go.
    const changes = snap.documents.changes;
    expect(changes.map((c) => [c.moduleId, c.kind, c.entry?.kind ?? null])).toEqual([
      ["module:S100", "new", "item"],
      ["module:S100", "page", null],
    ]);
    const room = changes
      .find((c) => c.kind === "page")
      ?.units[0]?.parts[0]?.filter((run) => run.mark === "added")
      .map((run) => run.text);
    expect(room).toEqual(["Die Vorlesung ist ab sofort im Hörsaal 21."]);
    await store.actions.documents.markChangesSeen(changes.map((c) => c.id));
    expect(store.getSnapshot().documents.changes).toEqual([]);
    // Search: the demo PDFs' text is read into the index after the refresh; a word inside a longer one and a typo still find it.
    const search = await until(async () => {
      const result = await store.actions.documents.searchDocuments("gewinnfunktion");
      expect(result.kind === "ok" && result.unindexed).toBe(0);
      return result;
    });
    const found = (result: typeof search) =>
      result.kind === "ok" ? result.hits.map((hit) => hit.file.moduleCode) : [];
    expect(found(search)).toContain("S100");
    const typo = await store.actions.documents.searchDocuments("Gewinfunktion");
    expect(typo.kind === "ok" && typo.corrected).toEqual([{ term: "gewinfunktion", word: "gewinnfunktion" }]);
    expect(found(await store.actions.documents.searchDocuments("Formelsammlung"))).toEqual(["S100"]);
    // S100's week plan marks this week's row ("Diese Woche").
    const s100Page = snap.documents.coursePages.find((page) => page.moduleCode === "S100");
    const tables = s100Page?.blocks.flatMap((block) => (block.kind === "table" ? [block] : [])) ?? [];
    expect(s100Page?.thisWeek.map(({ table, row }) => tables[table]?.rows[row]?.[1])).toEqual([["09.11.2026"]]);
    // S100's session folders carry date, times and topic for their row; the title stays the ILIAS name.
    const sessionFolder = snap.documents.folder("module:S100")?.folders.find((f) => f.session !== null);
    expect(sessionFolder?.session).toMatchObject({
      startMinute: 615,
      endMinute: 705,
      endDate: null,
      topic: expect.stringMatching(/^Sitzung \d+: \S/),
    });
    expect(sessionFolder?.title).toBe(
      `${sessionFolder?.session?.date ?? ""}, 10:15 - 11:45: ${sessionFolder?.session?.topic ?? ""}`,
    );

    // Notifications: demo mode never asks by itself; the switch asks once and plans, never an ILIAS title on the lock screen.
    expect(env.notifications.requests()).toBe(0);
    await store.actions.settings.setNotifications(true);
    expect(env.notifications.requests()).toBe(1);
    expect(env.notifications.scheduled.length).toBeGreaterThan(0);
    const iliasTitles = snap.study.events.filter((e) => e.source === "ilias").map((e) => e.title);
    for (const n of env.notifications.scheduled)
      for (const title of iliasTitles) expect(`${n.title} ${n.body}`).not.toContain(title);

    // 3c. Rating a card persists; undo takes it back. B180 has only new cards (S100 has a history, so a due card comes first).
    const session = await store.actions.learning.startLearning({ deckId: "demo-deck-b180" });
    const shown = session.getSnapshot();
    expect(shown.card).not.toBeNull();
    expect(shown.preview).toHaveLength(4);
    const cardId = shown.card?.cardId;
    // Einfach: the card leaves today's queues, so it counts as done (Gut would keep it in its learning steps).
    await session.answer(4, 4000);
    expect(session.getSnapshot()).toMatchObject({ done: 1, canUndo: true });
    expect(store.getSnapshot().learning.due.new).toBe(newBefore - 1);
    await session.undo();
    expect(session.getSnapshot()).toMatchObject({ done: 0, canUndo: false });
    expect(session.getSnapshot().card?.cardId).toBe(cardId);
    expect(store.getSnapshot().learning.due.new).toBe(newBefore);
    await session.answer(4, 3000);
    session.close();
    const after = store.getSnapshot();
    expect(after.learning.due.new).toBe(newBefore - 1);
    expect(after.learning.stats(null).today.reviews).toBe(1);

    // A few user writes to see after the restart.
    await store.actions.study.setModuleState("S220", { status: "registered" });
    await store.actions.study.addTodo({ text: "Neues To-do" });
    const pick = after.plan.today.find((p) => p.kind === "chapter");
    if (pick?.kind !== "chapter") throw new Error("no chapter in Heute");
    const sharesOf = (s: AppSnapshot) =>
      s.plan.modules.find((p) => p.moduleCode === pick.moduleCode)?.chapters[pick.index]?.share;
    expect(sharesOf(after)).toBeLessThan(1);
    await store.actions.learning.setTick(pick.moduleCode, pick.key, true);
    expect(sharesOf(store.getSnapshot())).toBe(1);
    const before = store.getSnapshot();

    // 3d. Restart from the same database.
    await store.close();
    stores.splice(stores.indexOf(store), 1);
    const again = open(env);
    await again.ready;
    const restored = again.getSnapshot();
    expect(restored).toMatchObject({ ready: true, onboarded: true, demo: true });
    expect(restored.connections.uniLogin.state).toBe("verified");
    expect(restored.study.events.length).toBe(before.study.events.length);
    expect(restored.study.modules).toEqual(before.study.modules);
    expect(restored.todos).toEqual(before.todos);
    expect(restored.timetable.sessions.length).toBe(before.timetable.sessions.length);
    expect(restored.learning.due).toEqual(before.learning.due);
    expect(restored.learning.stats(null).today.reviews).toBe(1);
    expect(restored.plan.modules.length).toBe(before.plan.modules.length);
    expect(sharesOf(restored)).toBe(1);
    expect(restored.documents.modules).toEqual(before.documents.modules);
    expect(allFiles(restored)).toEqual(allFiles(before));
  });
});
