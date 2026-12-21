/** Representative schema-validated coverage for every MCP tool on the demo snapshot. */
import Ajv from "ajv";
import { beforeAll, describe, expect, it } from "vitest";
import { memoryPlanInbox, testPlanWriter, withPlanRows } from "../plan/testing";
import { callTool, demoSnapshotAt, recordOf, testHandler, withAppParts, type ToolCall } from "../testing";
import { PLAN_TOOLS, TOOLS } from "./registry";
import { MAX_RESULT_BYTES } from "./result";

const SENT_CARDS = "# Kapitel 1\nHaus :: house\nBaum ::: tree\nDer {{c1::Hund}} bellt.\n";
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
  const planLink = await testHandler({
    load: { kind: "ok", record: recordOf(withPlanRows(await demoSnapshotAt())) },
    plan: testPlanWriter(withParts.clock, memoryPlanInbox().store),
  });
  callOnPlanLink = (name, args) => callTool(planLink.handle, name, args);
});

function checkResult(result: ToolCall, tool: string, schemas = validators, expectError = false) {
  const text = result.content[0]?.text ?? "";
  expect(result.content).toHaveLength(1);
  expect(new TextEncoder().encode(text).length).toBeLessThanOrEqual(MAX_RESULT_BYTES);
  if (expectError) {
    expect(result.isError).toBe(true);
    expect(result.structuredContent).toBeUndefined();
    return JSON.parse(text) as Record<string, unknown>;
  }
  expect(result.isError, text).toBeUndefined();
  expect(result.structuredContent).toEqual(JSON.parse(text));
  const validate = schemas.get(tool);
  expect(validate?.(result.structuredContent), JSON.stringify(validate?.errors)).toBe(true);
  return result.structuredContent as Record<string, unknown>;
}

describe("MCP tools on the demo snapshot", () => {
  const CORE_CASES: readonly [string, Record<string, unknown>][] = [
    ["overview", {}],
    ["timetable", { changes_only: true }],
    ["dates", { kind: "exam", days: 120 }],
    ["study_progress", {}],
    ["study_plan", {}],
    ["documents", {}],
    ["todos", { include_done: true }],
    ["mensa", {}],
    ["send_flashcards", { title: "Testvokabeln", module: "b 110", cards: SENT_CARDS }],
  ];

  it.each(CORE_CASES)("%s returns valid schema-conformant content within the byte cap", async (tool, args) => {
    const run = tool === "study_plan" || tool === "documents" ? callWithParts : call;
    const out = checkResult(await run(tool, args), tool);
    if (tool === "send_flashcards") expect(out.status).toBe("queued");
    if (tool === "study_progress") expect(out.programme).toBeDefined();
  });

  it("handles app-parts tools and plan-link tools with schema validation", async () => {
    const missing = checkResult(await call("documents", {}), "documents", validators, true);
    expect((missing.error as { code: string }).code).toBe("not_available");
    const docs = checkResult(await callWithParts("documents", { module: "B180" }), "documents");
    expect((docs.files as unknown[]).length).toBeGreaterThan(0);
    const sp = checkResult(await callOnPlanLink("study_plan", { module: "S100" }), "study_plan", planValidators);
    expect(sp.modules).toBeDefined();
    const upd = checkResult(
      await callOnPlanLink("update_study_plan", { module: "S100", understood: "3.2, 4" }),
      "update_study_plan",
      planValidators,
    );
    expect(upd.status).toBe("queued");
    const err = checkResult(
      await callOnPlanLink("update_study_plan", { module: "B180", understood: "999" }),
      "update_study_plan",
      planValidators,
      true,
    );
    expect((err.error as { code: string }).code).toBe("unknown_chapter");
  });

  it("covers every registered tool", () => {
    expect(new Set(CORE_CASES.map(([t]) => t))).toEqual(new Set(TOOLS.map((t) => t.name)));
    expect(new Set([...CORE_CASES.map(([t]) => t), "update_study_plan"])).toEqual(
      new Set(PLAN_TOOLS.map((t) => t.name)),
    );
  });
});
