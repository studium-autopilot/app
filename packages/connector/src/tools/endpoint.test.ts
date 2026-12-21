/** Tiered tool exposure on `/mcp`: reading-only vs decks vs plan inbox vs deck deletions. */
import { describe, expect, it } from "vitest";
import { testPlanWriter } from "../plan/testing";
import { callTool, errorOf, fixedClock, request, testHandler } from "../testing";
import { DECK_INSTRUCTIONS, INSTRUCTIONS } from "../text";

type Handle = Awaited<ReturnType<typeof testHandler>>["handle"];

const legacy = async (handle: Handle, method: string) => {
  const response = await handle(
    request({
      headers: { authorization: "Bearer test", "mcp-protocol-version": "2025-06-18" },
      body: { jsonrpc: "2.0", id: 1, method, params: {} },
    }),
  );
  return (JSON.parse(response.body) as { result: Record<string, unknown> }).result;
};

const modern = async (handle: Handle, method: string) => {
  const meta = {
    "io.modelcontextprotocol/protocolVersion": "2026-07-28",
    "io.modelcontextprotocol/clientCapabilities": {},
  };
  const headers = { authorization: "Bearer test", "mcp-protocol-version": "2026-07-28", "mcp-method": method };
  const response = await handle(request({ headers, body: { jsonrpc: "2.0", id: 1, method, params: { _meta: meta } } }));
  return (JSON.parse(response.body) as { result: Record<string, unknown> }).result;
};

const READING = ["overview", "timetable", "dates", "study_progress", "study_plan", "documents", "todos", "mensa"];
const toolNames = (result: Record<string, unknown>) => (result.tools as { name: string }[]).map((t) => t.name);

describe("tiered tool exposure on /mcp", () => {
  it("offers only the 8 reading tools and read-only instructions without decks", async () => {
    const { handle } = await testHandler({ deck: null });
    expect((await legacy(handle, "initialize")).instructions).toBe(INSTRUCTIONS);
    expect(await modern(handle, "server/discover")).toMatchObject({
      instructions: INSTRUCTIONS,
      cacheScope: "private",
    });
    const list = await modern(handle, "tools/list");
    expect([toolNames(list), list.cacheScope]).toEqual([READING, "private"]);
    expect(errorOf(await callTool(handle, "send_flashcards", { title: "T", cards: "A :: B" })).message).toBe(
      'There is no tool "send_flashcards".',
    );
  });

  it("adds send_flashcards with deck inbox and update_study_plan only with plan inbox", async () => {
    const decks = await testHandler();
    expect(toolNames(await modern(decks.handle, "tools/list"))).toEqual([...READING, "send_flashcards"]);
    expect((await legacy(decks.handle, "initialize")).instructions).toBe(DECK_INSTRUCTIONS);
    expect(errorOf(await callTool(decks.handle, "update_study_plan", { share: "60" })).message).toBe(
      'There is no tool "update_study_plan".',
    );

    const planned = await testHandler({ plan: testPlanWriter(decks.clock) });
    expect(toolNames(await modern(planned.handle, "tools/list"))).toEqual([
      ...READING,
      "send_flashcards",
      "update_study_plan",
    ]);
    // Plan inbox without decks stays on reading tools only.
    const planOnly = await testHandler({ deck: null, plan: testPlanWriter(decks.clock) });
    expect(errorOf(await callTool(planOnly.handle, "update_study_plan", { share: "60" })).message).toBe(
      'There is no tool "update_study_plan".',
    );
    expect(errorOf(await callTool(planned.handle, "delete_flashcards", { decks: "deck-a1" })).message).toBe(
      'There is no tool "delete_flashcards".',
    );
  });

  it("adds delete_flashcards last only to a plan link whose app deletes decks", async () => {
    const deleting = await testHandler({ plan: testPlanWriter(fixedClock()), deletes: true });
    expect(toolNames(await modern(deleting.handle, "tools/list"))).toEqual([
      ...READING,
      "send_flashcards",
      "update_study_plan",
      "delete_flashcards",
    ]);
    expect((await legacy(deleting.handle, "initialize")).instructions).toBe(DECK_INSTRUCTIONS);
    // Without the plan inbox the announcement gives nothing.
    const withoutPlan = await testHandler({ deletes: true });
    expect(toolNames(await modern(withoutPlan.handle, "tools/list"))).toEqual([...READING, "send_flashcards"]);
  });
});
