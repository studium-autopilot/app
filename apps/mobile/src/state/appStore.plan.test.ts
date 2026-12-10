import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it } from "vitest";
import { CENTRAL_BASE_URL, semesterModules, type Clock } from "@studium-autopilot/core";
import { openNodeDb } from "../data/testing/nodeDb";
import { syncedTx } from "../data/testing/syncedTx";
import { putRow } from "../data/userRows";
import { createTestEnvironment, type TestEnvironment } from "../services/testing/nodeDeps";
import { sheetStart } from "../screens/learning/chapterListModel";
import { createAppStore, type AppStoreHandle } from "./appStore";

const MONDAY: Clock = { now: () => Date.UTC(2026, 10, 9, 9, 0) };
const TUESDAY: Clock = { now: () => Date.UTC(2026, 10, 10, 9, 0) };
const CENTRAL_DIR = fileURLToPath(new URL("../../../../packages/demo/data/central-v1/", import.meta.url));

const stores: AppStoreHandle[] = [];
afterEach(async () => {
  while (stores.length) await stores.pop()?.close();
});

/** Live mode with the central data served from the snapshot. */
function liveStore(env: TestEnvironment, clock = MONDAY): AppStoreHandle {
  const store = createAppStore({
    ...env.deps(clock),
    centralGet: async (url) => {
      const name = url.slice(CENTRAL_BASE_URL.length).split("?")[0] ?? "";
      return { status: 200, bytes: new Uint8Array(await readFile(join(CENTRAL_DIR, name))) };
    },
  });
  stores.push(store);
  return store;
}

const planOf = (store: AppStoreHandle, code: string) => store.getSnapshot().plan.modules.find((p) => p.moduleCode === code);
const sharesOf = (store: AppStoreHandle, code: string) => planOf(store, code)?.chapters.map((c) => c.share);

/** A first-semester student whose central data is in, with S100 running. */
async function student(env: TestEnvironment, clock = MONDAY): Promise<AppStoreHandle> {
  const store = liveStore(env, clock);
  await store.actions.completeOnboarding({ studyStart: "WS 2026/27", track: "economics" });
  await store.actions.setModuleState("S100", { status: "running" });
  await store.actions.refresh();
  return store;
}

describe("study-plan ticks", () => {
  it("tick and untick a chapter by its key", async () => {
    const store = await student(createTestEnvironment());
    await store.actions.setTick("S100", "S100:WS 2026/27:1", true);
    expect(sharesOf(store, "S100")?.[0]).toBe(1);
    await store.actions.setTick("S100", "S100:WS 2026/27:1", false);
    expect(sharesOf(store, "S100")?.[0]).toBe(0);
  });

  it("tick a chapter or sub-chapter in the chapter sheet by the rules an assistant's change follows too", async () => {
    const store = await student(createTestEnvironment());
    await store.actions.setModuleState("E101", { status: "running" });
    const chapter = () => planOf(store, "E101")!.chapters[0]!;
    const parts = () => chapter().parts.map((part) => part.done);
    await store.actions.setUnderstood("E101", chapter().key, true);
    expect([chapter().ticked, parts().every(Boolean)]).toEqual([true, true]);
    // One sub-chapter unticked of a chapter ticked whole: the chapter goes, the other sub-chapters stay understood.
    await store.actions.setUnderstood("E101", chapter().parts[1]!.key, false);
    expect([chapter().ticked, parts()]).toEqual([false, parts().map((_, i) => i !== 1)]);
    // The chapter unticked: none of it stays.
    await store.actions.setUnderstood("E101", chapter().key, false);
    expect(parts().some(Boolean)).toBe(false);
  });

  it("regression: ticks stored before 09.11.2026 move once to the new keys; another semester's ticks stay out", async () => {
    const env = createTestEnvironment();
    const first = await student(env);
    expect(sharesOf(first, "S100")?.slice(0, 3)).toEqual([0, 0, 0]);
    await stores.splice(stores.indexOf(first), 1)[0]?.close();

    // Rows as the app wrote them until 09.11.2026 (key with a title hash, number and title next to it), and a tick of the list
    // of last winter: a retaken module starts unticked.
    const db = openNodeDb(env.dbPath);
    const at = { at: 1, by: "dtest" };
    const old = (key: string, number: string, title: string, done: boolean) => putRow(syncedTx(db), "tick", key, { key, moduleCode: "S100", number, title, done }, at);
    await old("S100:1:0f0f0f0f", "1", "Lineare Algebra", true);
    await old("S100:2:0e0e0e0e", "2", "Eigenschaften von univariaten Funktionen", false);
    await putRow(syncedTx(db), "tick", "S100:WS 2025/26:3", { key: "S100:WS 2025/26:3", moduleCode: "S100", done: true }, at);

    const store = liveStore(env);
    await store.ready;
    expect(sharesOf(store, "S100")?.slice(0, 3)).toEqual([1, 0, 0]);
    const rows = await db.all<{ key: string; deleted: number }>("SELECT key, deleted FROM user_row WHERE kind = 'tick' ORDER BY key", []);
    expect(rows).toEqual([
      { key: "S100:1:0f0f0f0f", deleted: 1 },
      { key: "S100:2:0e0e0e0e", deleted: 1 },
      { key: "S100:WS 2025/26:3", deleted: 0 },
      { key: "S100:WS 2026/27:1", deleted: 0 },
    ]);
  });
});

describe("study-plan settings", () => {
  it("regression: the \"Lernzeit heute\" stepper sets today only; tomorrow has its weekday's minutes", async () => {
    const env = createTestEnvironment();
    const monday = await student(env);
    expect(monday.getSnapshot().plan.minutes).toBe(120);
    await monday.actions.setDailyMinutes(30);
    expect(monday.getSnapshot().plan.minutes).toBe(30);
    await stores.splice(stores.indexOf(monday), 1)[0]?.close();
    const tuesday = liveStore(env, TUESDAY);
    await tuesday.ready;
    expect(tuesday.getSnapshot().plan.minutes).toBe(120);
    await tuesday.actions.setPlanSettings({ minutes: [120, 45, 120, 120, 120, 60, 0] });
    expect(tuesday.getSnapshot().plan.minutes).toBe(45);
  });

  it("share, plan start, pre-learning and time by past exams shape the plan", async () => {
    const env = createTestEnvironment();
    const store = await student(env);
    const before = planOf(store, "S100")!;
    expect(before.status.kind).toBe("behind");

    await store.actions.setPlanSettings({ sharePercent: 80 });
    expect(planOf(store, "S100")!.target > before.target).toBe(true);

    // "Ab heute planen": the plan starts this week, so nothing is behind yet.
    await store.actions.setPlanSettings({ start: { semester: "WS 2026/27", from: "2026-11-09" } });
    expect(planOf(store, "S100")!.status.kind).not.toBe("behind");
    expect(planOf(store, "S100")!.weeks[0]!.monday).toBe("2026-11-09");

    await store.actions.setPlanSettings({ timeByPastExams: ["S100"] });
    expect(planOf(store, "S100")!.chapters.map((c) => c.minutes)).not.toEqual(before.chapters.map((c) => c.minutes));

    await store.actions.setPlanSettings({ preLearn: false });
    expect(planOf(store, "S100")!.chapters.some((c) => c.flags.estimated)).toBe(true);
  });
});

describe("Heute", () => {
  it("regression: the day stays put; a checked row counts its minutes, survives a restart, and the list doesn't refill", async () => {
    const env = createTestEnvironment();
    const store = await student(env);
    const before = store.getSnapshot().plan.today;
    expect(before.length).toBeGreaterThan(1);
    await store.actions.checkToday(before[0]!, true);
    expect(store.getSnapshot().plan.today).toEqual(before.slice(1));
    await stores.splice(stores.indexOf(store), 1)[0]?.close();

    const again = liveStore(env);
    await again.ready;
    expect(again.getSnapshot().plan.today).toEqual(before.slice(1));
    await again.actions.checkToday(before[0]!, false);
    expect(again.getSnapshot().plan.today).toEqual(before);
  });

  it("regression: a row of sub-chapters ticks exactly those, not the whole chapter", async () => {
    const store = await student(createTestEnvironment());
    const pick = store.getSnapshot().plan.today.find((p) => p.kind === "chapter" && p.parts.length > 0);
    expect(pick).toMatchObject({ moduleCode: "E101", parts: ["1.1", "1.2", "1.3", "1.4"].map((n) => `E101:WS 2026/27:1/${n}`) });
    await store.actions.checkToday(pick!, true);
    expect(sharesOf(store, "E101")?.[0]).toBeCloseTo(0.4);
  });

  it("regression: a check ticks and keeps the row in today's record in one write, as an own event and its note", async () => {
    const env = createTestEnvironment();
    const store = await student(env);
    const pick = store.getSnapshot().plan.today.find((p) => p.kind === "chapter" && p.parts.length === 0 && p.part === undefined);
    await store.actions.checkToday(pick!, true);
    const id = await store.actions.addOwnEvent({ title: "Lerngruppe", category: "event", start: "2026-11-12", note: "Raum 3" });
    await stores.splice(stores.indexOf(store), 1)[0]?.close();
    const db = openNodeDb(env.dbPath);
    const stamp = (kind: string, key: string) => db.get<{ at: number }>("SELECT updated_at AS at FROM user_row WHERE kind = ? AND key = ?", [kind, key]);
    const ticked = await stamp("tick", pick?.kind === "chapter" ? pick.key : "");
    const added = await stamp("ownEvent", id);
    expect([ticked, added].every((row) => typeof row?.at === "number")).toBe(true);
    expect(ticked).toEqual(await stamp("setting", "planDay"));
    expect(added).toEqual(await stamp("eventState", id));
    await db.close();
  });
});

describe("own chapter lists (No. 16)", () => {
  const semester = "WS 2026/27";

  it("a module without a list gets one from the sheet's text, planned from this week; an edit keeps its ticks, also after a restart", async () => {
    const env = createTestEnvironment();
    const store = await student(env);
    // A module the student takes this semester that the central data has no list for.
    const central = store.getSnapshot().plan.lists.central;
    const code = store.getSnapshot().study.catalog.modules.find((m) => m.ects && m.countsTowardDegree && !central.some((l) => l.moduleCode === m.code))?.code;
    expect(code).toBeDefined();
    await store.actions.setModuleState(code!, { status: "running" });
    expect(semesterModules(store.getSnapshot().study, "2026-11-09", store.getSnapshot().timetable)).toContain(code);
    expect(planOf(store, code!)).toBeUndefined();
    const id = { moduleCode: code!, semester };
    expect(await store.actions.saveChapterList({ ...id, text: "1 Einführung · 28 S.\n2 Märkte\n  2.1 Angebot", source: "" })).toBeNull();
    const plan = planOf(store, code!);
    expect(plan).toMatchObject({ own: true, since: "2026-11-09", central: false, askSwitch: false });
    expect(plan?.chapters.map((c) => [c.number, c.title, c.minutes])).toEqual([
      ["1", "Einführung", 55],
      ["2", "Märkte", 20],
    ]);
    expect(plan?.status.kind).not.toBe("behind");
    await store.actions.setTick(code!, plan!.chapters[1]!.key, true);

    // Renumbered, a chapter renamed in its place, a sub-chapter added: the tick stays with "Märkte".
    await store.actions.saveChapterList({ ...id, text: "Grundlagen\nMärkte\n  Angebot\n  Nachfrage", source: "" });
    expect(planOf(store, code!)?.chapters.map((c) => [c.title, c.ticked])).toEqual([
      ["Grundlagen", false],
      ["Märkte", true],
    ]);
    await stores.splice(stores.indexOf(store), 1)[0]?.close();
    const again = liveStore(env);
    await again.ready;
    expect(planOf(again, code!)?.chapters.map((c) => [c.title, c.ticked])).toEqual([
      ["Grundlagen", false],
      ["Märkte", true],
    ]);
  });

  it("an own copy of a central list keeps its ticks; a switch carries ticks by title and says what found none; delete and undo", async () => {
    const store = await student(createTestEnvironment());
    const id = { moduleCode: "S100", semester };
    const central = planOf(store, "S100")!;
    await store.actions.setTick("S100", central.chapters[0]!.key, true);
    const text = sheetStart("S100", semester, store.getSnapshot().plan.lists).choices[0]!.text;
    await store.actions.saveChapterList({ ...id, text: `${text}\nWiederholung`, source: "aus der zentralen Liste" });
    const mine = planOf(store, "S100")!;
    // Made from the central list on purpose: no switch offered.
    expect(mine).toMatchObject({ own: true, central: true, askSwitch: false });
    expect(mine.chapters[0]).toMatchObject({ key: central.chapters[0]!.key, ticked: true });
    expect(mine.chapters.at(-1)?.title).toBe("Wiederholung");

    await store.actions.setTick("S100", mine.chapters.at(-1)!.key, true);
    expect(await store.actions.updateChapterList(id, { active: false })).toBe(1);
    expect(planOf(store, "S100")).toMatchObject({ own: false, ownStored: true });
    expect(planOf(store, "S100")?.chapters[0]?.ticked).toBe(true);
    expect(await store.actions.updateChapterList(id, { active: true })).toBe(0);
    expect(planOf(store, "S100")?.chapters.at(-1)?.ticked).toBe(true);

    const before = await store.actions.deleteChapterList(id);
    expect(planOf(store, "S100")).toMatchObject({ own: false, ownStored: false });
    await store.actions.restoreChapterList(id, before);
    expect(planOf(store, "S100")?.own).toBe(true);
  });

  it("offers the switch once when the central data brings a list after the own one", async () => {
    const env = createTestEnvironment();
    const first = await student(env);
    await stores.splice(stores.indexOf(first), 1)[0]?.close();
    // An own list made while S100 had no central one.
    const db = openNodeDb(env.dbPath);
    const own = { moduleCode: "S100", semester, chapters: [{ id: "k001", title: "Lineare Algebra" }], source: "", since: "2026-11-09", active: true, kept: false };
    await putRow(syncedTx(db), "chapterList", `S100:${semester}`, own, { at: 1, by: "dtest" });

    const store = liveStore(env);
    await store.ready;
    expect(planOf(store, "S100")).toMatchObject({ own: true, askSwitch: true });
    await store.actions.updateChapterList({ moduleCode: "S100", semester }, { kept: true });
    expect(planOf(store, "S100")).toMatchObject({ own: true, askSwitch: false });
  });
});
