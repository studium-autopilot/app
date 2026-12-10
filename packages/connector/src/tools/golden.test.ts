import Ajv from "ajv";
import { beforeAll, describe, expect, it } from "vitest";
import { callTool, demoSnapshotAt, recordOf, testHandler, withAppParts, type ToolCall } from "../testing";
import { MAX_RESULT_BYTES } from "./result";
import { memoryPlanInbox, testPlanWriter, withPlanRows } from "../plan/testing";
import { PLAN_TOOLS, TOOLS } from "./registry";

type Case = readonly [tool: string, label: string, args: Record<string, unknown>];

/** An invented deck: chapters, both directions, a cloze, and a line added to the answer above, which is kept and reported. */
const SENT_CARDS = "# Kapitel 1\nHaus :: house\nBaum ::: tree\nein Laubbaum\n\nDer {{c1::Hund}} bellt.\n\n# Kapitel 2\nstd::vector :: ein Container\n";

/** Each tool with two or three argument sets on the demo student's Monday; the answers live in `golden/` as files. */
const CASES: readonly Case[] = [
  ["overview", "default", {}],
  ["overview", "three-days", { days: 3 }],
  ["overview", "two-weeks", { days: 14 }],
  ["timetable", "default", {}],
  ["timetable", "changes-only", { changes_only: true }],
  ["timetable", "s100-from-wednesday", { from: "2026-11-18", days: 3, module: "S100" }],
  ["timetable", "beyond-the-data", { from: "2026-12-07", days: 28, module: "B180" }],
  ["dates", "default", {}],
  ["dates", "exams-four-months", { kind: "exam", days: 120 }],
  ["dates", "everything-half-a-year", { from: "2026-11-01", days: 180, include_done: true }],
  ["study_progress", "default", {}],
  ["study_progress", "s100", { module: "S100" }],
  ["study_plan", "default", {}],
  ["documents", "default", {}],
  ["todos", "default", {}],
  ["todos", "with-done", { include_done: true }],
  ["mensa", "default", {}],
  ["mensa", "wilhelmstrasse-tomorrow", { canteen: "wilhelmstrasse", date: "tomorrow" }],
  ["mensa", "closed-canteen", { canteen: "prinz-karl" }],
  // An inbox in memory (`testing.ts`): queued, then the same notes again, then a text that would lose lines.
  ["send_flashcards", "queued", { title: "Testvokabeln Englisch", module: "b 110", cards: SENT_CARDS }],
  ["send_flashcards", "unchanged", { title: "Testvokabeln Englisch", module: "B110", cards: SENT_CARDS }],
  ["send_flashcards", "lines-lost", { title: "Testvokabeln", cards: "Haus :: house\n\nnur ein Satz ohne Trenner\n\nBaum :: tree\n{{c1::offen\n" }],
];

/** The demo leaves the app's own parts out; these run on invented ones (`TEST_APP_PARTS`) to pin how the tools write them. */
const APP_PART_CASES: readonly Case[] = [
  ["overview", "app-parts", { days: 3 }],
  ["study_plan", "app-parts", {}],
  ["study_plan", "app-parts-b180", { module: "B180" }],
  ["documents", "app-parts", {}],
  ["documents", "app-parts-b180-week", { module: "B180", days: 7 }],
];

/**
 * A plan link's own tools, on invented chapter rows (`plan/testing.ts`) and a plan inbox in memory: the variant of study_plan with
 * and without module, then update_study_plan queued, the same again, the share alone, and an id that isn't a chapter.
 */
const PLAN_CASES: readonly Case[] = [
  ["study_plan", "plan-link", {}],
  ["study_plan", "plan-link-chapters", { module: "S100, B180" }],
  ["update_study_plan", "queued", { module: "S100", understood: "3.2, 4", not_understood: "3/3.1" }],
  ["update_study_plan", "unchanged", { module: "S100", understood: "3/3.2 4", not_understood: "3.1" }],
  ["update_study_plan", "share", { share: "60" }],
  ["update_study_plan", "unknown-chapter", { module: "B180", understood: "2, 9, Testkapitel" }],
];

const ajv = new Ajv({ strict: true, allErrors: true });
const validators = new Map(TOOLS.map((tool) => [tool.name, ajv.compile(tool.outputSchema)]));
const planValidators = new Map(PLAN_TOOLS.map((tool) => [tool.name, ajv.compile(tool.outputSchema)]));
let call: (name: string, args: unknown) => Promise<ToolCall>;
let callWithParts: (name: string, args: unknown) => Promise<ToolCall>;
let callOnPlanLink: (name: string, args: unknown) => Promise<ToolCall>;

beforeAll(async () => {
  const { handle } = await testHandler();
  call = (name, args) => callTool(handle, name, args);
  const withParts = await testHandler({ load: { kind: "ok", record: recordOf(withAppParts(await demoSnapshotAt())) } });
  callWithParts = (name, args) => callTool(withParts.handle, name, args);
  const planLink = await testHandler({ load: { kind: "ok", record: recordOf(withPlanRows(await demoSnapshotAt())) }, plan: testPlanWriter(withParts.clock, memoryPlanInbox().store) });
  callOnPlanLink = (name, args) => callTool(planLink.handle, name, args);
});

async function matchesGolden(result: ToolCall, tool: string, label: string, schemas = validators) {
  const text = result.content[0]?.text ?? "";
  expect(result.content).toHaveLength(1);
  expect(new TextEncoder().encode(text).length).toBeLessThanOrEqual(MAX_RESULT_BYTES);
  await expect(`${JSON.stringify(JSON.parse(text), null, 2)}\n`).toMatchFileSnapshot(`golden/${tool}-${label}.json`);
  if (result.isError) {
    expect(result.structuredContent).toBeUndefined();
    return;
  }
  expect(result.structuredContent).toEqual(JSON.parse(text));
  const validate = schemas.get(tool);
  expect(validate?.(result.structuredContent), JSON.stringify(validate?.errors)).toBe(true);
}

describe("golden answers on the demo snapshot", () => {
  it.each(CASES)("%s %s", async (tool, label, args) => matchesGolden(await call(tool, args), tool, label));

  it.each(APP_PART_CASES)("%s %s", async (tool, label, args) => {
    const result = await callWithParts(tool, args);
    expect(result.isError, result.content[0]?.text).toBeUndefined();
    await matchesGolden(result, tool, label);
  });

  it.each(PLAN_CASES)("on a plan link, %s %s", async (tool, label, args) => matchesGolden(await callOnPlanLink(tool, args), tool, label, planValidators));

  it("answers every tool, so each is covered here", () => {
    expect(new Set(CASES.map(([tool]) => tool))).toEqual(new Set(TOOLS.map((tool) => tool.name)));
    expect(new Set([...CASES, ...PLAN_CASES].map(([tool]) => tool))).toEqual(new Set(PLAN_TOOLS.map((tool) => tool.name)));
  });
});
