import { describe, expect, it, vi } from "vitest";
import { publishedCalendar } from "@studium-autopilot/core";
import type { EntryRow, StudyRows } from "@studium-autopilot/notion";
import { putTodo } from "../../data/userRepo";
import { createAppStore } from "../../state/appStore";
import { cloneSeededDemoEnv, DEMO_REFRESH_TEST_MS } from "../../state/testing/connectorStore";
import { openRuntime } from "../openRuntime";
import { writeRows } from "../rowWrite";
import { closeRuntime } from "../sync/testing/hookedRuntime";
import { createTestEnvironment } from "../testing/nodeDeps";
import { applyIncoming } from "./incoming";
import { eventIdOf, notionRows } from "./rows";

vi.setConfig({ testTimeout: DEMO_REFRESH_TEST_MS });

/** Wednesday 11 November 2026, 12:00 in Berlin. */
const NOON = Date.UTC(2026, 10, 11, 11, 0);

/** The demo student's rows; made once, as the seeded store takes its time. */
let made: Promise<StudyRows> | undefined;
const demoRows = () => (made ??= load());
async function load(): Promise<StudyRows> {
  const env = await cloneSeededDemoEnv();
  const store = createAppStore(env.deps({ now: () => NOON }));
  await store.ready;
  const rows = notionRows(store.getSnapshot());
  await store.close();
  return rows;
}

const find = (rows: StudyRows, title: string, date?: string): EntryRow | undefined =>
  rows.entries.find((row) => row.title === title && (date === undefined || row.when.date === date));

describe("the rows the student reads in Notion", () => {
  it("says in the title that a lesson is called off, as a card shows little else", async () => {
    const rows = await demoRows();
    expect(find(rows, "Fällt aus: Vorlesung B180 Jahresabschluss", "2026-11-10")).toBeDefined();
    expect(find(rows, "Vorlesung B180 Jahresabschluss", "2026-11-10")).toBeUndefined();
  });

  it("names a group as the app does, and none for a lecture", async () => {
    const rows = await demoRows();
    const hints = rows.entries.flatMap((row) => (row.hint === undefined ? [] : [{ kind: row.kind, hint: row.hint }]));
    expect(hints.filter(({ hint }) => /(^|· )\d+$/.test(hint))).toEqual([]);
    expect(hints.filter(({ kind, hint }) => kind === "lecture" && hint.includes("Gruppe"))).toEqual([]);
    expect(hints.some(({ kind, hint }) => kind === "tutorial" && hint.includes("Gruppe 2"))).toBe(true);
  });

  it("names a registration as Termine does, on the day it closes", async () => {
    const rows = await demoRows();
    const row = find(rows, "Anmeldung: Tutorial on Global Strategy");
    expect(row).toMatchObject({ kind: "registration", when: { date: "2026-12-04", start: 720 } });
    expect(row?.hint).toMatch(/^ab Mo 02\.11\./);
    for (const { title } of rows.entries.filter((entry) => entry.kind === "registration"))
      expect(title).toMatch(/anmeld|beleg|bewerb/i);
  });

  it("says a date is optional in the hint, not in its title", async () => {
    const rows = await demoRows();
    expect(rows.entries.filter((row) => /\(freiwillig\)/i.test(row.title))).toEqual([]);
    expect(rows.entries.some((row) => row.hint?.includes("freiwillig"))).toBe(true);
  });

  it("names a module by its code and title", async () => {
    const rows = await demoRows();
    expect(find(rows, "Klausur B180 Jahresabschluss")?.module).toBe("B180 Jahresabschluss");
    expect(rows.tasks.find((task) => task.module?.startsWith("S100"))?.module).toMatch(/^S100 Mathematische/);
  });

  it("carries one row per id, and a window's row leads back to its event", async () => {
    const rows = await demoRows();
    expect(new Set(rows.entries.map((row) => row.id)).size).toBe(rows.entries.length);
    expect(eventIdOf("talk#anmeldung")).toBe("talk");
    expect(eventIdOf("talk")).toBe("talk");
  });

  it("carries nothing beyond what the consent names", async () => {
    const rows = await demoRows();
    const keys = (list: readonly object[]) => [...new Set(list.flatMap((row) => Object.keys(row)))].sort();
    expect(keys(rows.entries)).toEqual([
      "done",
      "hint",
      "id",
      "kind",
      "link",
      "module",
      "place",
      "tickable",
      "title",
      "when",
    ]);
    expect(keys(rows.tasks)).toEqual(["done", "due", "id", "module", "title"]);
  });
});

it("adds a to-do from Notion once, and keeps the one another device brought meanwhile as it is", async () => {
  const env = createTestEnvironment();
  const rt = await openRuntime(env.deps({ now: () => NOON }), publishedCalendar(), () => undefined);
  const task = { id: "todo-n1", title: "Buch leihen", done: false };
  await writeRows(rt, (tx, at) => putTodo(tx, { id: "todo-n1", text: "Buch leihen", done: true }, at));
  await applyIncoming(rt, [
    { kind: "task-add", task },
    { kind: "task-add", task: { ...task, id: "todo-n2" } },
  ]);
  expect(rt.user.todos.map(({ id, done }) => [id, done])).toEqual([
    ["todo-n1", true],
    ["todo-n2", false],
  ]);
  await closeRuntime(rt);
});
