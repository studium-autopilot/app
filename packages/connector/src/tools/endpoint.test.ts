/**
 * What `/mcp` offers a token (`registry.ts` › `PERSONAL`): `send_flashcards` and the instructions that go with it only with an
 * inbox, which a token has when its link's app announced it shows sent decks (`access.ts`, held on D1 by
 * `apps/connector/src/appClient.test.ts`). Without one (a 1.0.0 app's link, the dev token) the list and the instructions are byte
 * for byte those from before the tool existed (`golden/tools-list-without-decks.json`, taken from that commit), and a call of it is
 * answered as any name the server doesn't have. Both lists are private to the token, since they differ per link. Likewise
 * `update_study_plan` only with a plan inbox, which a token has when its link's app announced it applies Lernplan changes: a deck
 * link's nine tools stay byte for byte those from before it (`golden/tools-list-with-decks.json`, taken from that commit).
 */
import { describe, expect, it } from "vitest";
import { callTool, errorOf, request, testHandler } from "../testing";
import { testPlanWriter } from "../plan/testing";
import { DECK_INSTRUCTIONS, INSTRUCTIONS } from "../text";

type Handle = Awaited<ReturnType<typeof testHandler>>["handle"];

const legacy = async (handle: Handle, method: string) => {
  const response = await handle(request({ headers: { authorization: "Bearer test", "mcp-protocol-version": "2025-06-18" }, body: { jsonrpc: "2.0", id: 1, method, params: {} } }));
  return { body: response.body, result: (JSON.parse(response.body) as { result: Record<string, unknown> }).result };
};

const modern = async (handle: Handle, method: string) => {
  const meta = { "io.modelcontextprotocol/protocolVersion": "2026-07-28", "io.modelcontextprotocol/clientCapabilities": {} };
  const headers = { authorization: "Bearer test", "mcp-protocol-version": "2026-07-28", "mcp-method": method };
  const response = await handle(request({ headers, body: { jsonrpc: "2.0", id: 1, method, params: { _meta: meta } } }));
  return (JSON.parse(response.body) as { result: Record<string, unknown> }).result;
};

const READING = ["overview", "timetable", "dates", "study_progress", "study_plan", "documents", "todos", "mensa"];

describe("/mcp for a token without an inbox (a 1.0.0 app's link, the dev token)", () => {
  it("lists the eight reading tools, byte for byte as before send_flashcards", async () => {
    const { handle } = await testHandler({ deck: null });
    const { result } = await legacy(handle, "tools/list");
    const list = JSON.stringify({ tools: result.tools });
    console.log(`/mcp without decks, tools/list: ${new TextEncoder().encode(list).length} bytes for ${(result.tools as unknown[]).length} tools`);
    await expect(`${list}\n`).toMatchFileSnapshot("golden/tools-list-without-decks.json");
  });

  it("gives the read-only instructions in both eras, and says its lists are the token's own", async () => {
    const { handle } = await testHandler({ deck: null });
    expect((await legacy(handle, "initialize")).result.instructions).toBe(INSTRUCTIONS);
    expect(await modern(handle, "server/discover")).toMatchObject({ instructions: INSTRUCTIONS, cacheScope: "private" });
    const list = await modern(handle, "tools/list");
    expect([(list.tools as { name: string }[]).map((tool) => tool.name), list.cacheScope]).toEqual([READING, "private"]);
  });

  it("answers send_flashcards as a tool it doesn't have, whatever the arguments", async () => {
    const { handle } = await testHandler({ deck: null });
    const unknown = errorOf(await callTool(handle, "no_such_tool", {}));
    for (const args of [{ title: "Testvokabeln", cards: "Haus :: house" }, {}]) {
      const refused = errorOf(await callTool(handle, "send_flashcards", args));
      expect(refused).toEqual({ ...unknown, message: 'There is no tool "send_flashcards".' });
      expect(refused.hint).toBe(`Tools: ${READING.join(", ")}.`);
    }
  });
});

describe("/mcp for a token with an inbox (a link whose app announced decks)", () => {
  it("lists the nine tools byte for byte as before update_study_plan", async () => {
    const { handle } = await testHandler();
    const { result } = await legacy(handle, "tools/list");
    const list = JSON.stringify({ tools: result.tools });
    console.log(`/mcp with decks, tools/list: ${new TextEncoder().encode(list).length} bytes for ${(result.tools as unknown[]).length} tools`);
    await expect(`${list}\n`).toMatchFileSnapshot("golden/tools-list-with-decks.json");
  });

  it("lists send_flashcards ninth and gives the instructions that don't promise as_of on every result", async () => {
    const { handle } = await testHandler();
    const list = await modern(handle, "tools/list");
    expect([(list.tools as { name: string }[]).map((tool) => tool.name), list.cacheScope]).toEqual([[...READING, "send_flashcards"], "private"]);
    expect((await legacy(handle, "initialize")).result.instructions).toBe(DECK_INSTRUCTIONS);
    expect((await callTool(handle, "send_flashcards", { title: "Testvokabeln", cards: "Haus :: house" })).isError).toBeUndefined();
  });
});

describe("/mcp for a token with a plan inbox (a link whose app announced it applies Lernplan changes)", () => {
  it("lists update_study_plan tenth, study_plan's variant in its place, with the deck instructions", async () => {
    const { handle, clock } = await testHandler();
    const planned = await testHandler({ plan: testPlanWriter(clock) });
    const list = await modern(planned.handle, "tools/list");
    const tools = list.tools as { name: string; description: string }[];
    expect([tools.map((tool) => tool.name), list.cacheScope]).toEqual([[...READING, "send_flashcards", "update_study_plan"], "private"]);
    expect((await legacy(planned.handle, "initialize")).result.instructions).toBe(DECK_INSTRUCTIONS);
    const plain = (await modern(handle, "tools/list")).tools as { name: string; description: string }[];
    expect(tools.find((tool) => tool.name === "study_plan")?.description).not.toBe(plain.find((tool) => tool.name === "study_plan")?.description);
  });

  it("is the only token offered update_study_plan: a deck link's and a 1.0.0 link's get the answer for a tool that doesn't exist", async () => {
    const decks = await testHandler();
    const reading = await testHandler({ deck: null });
    // A plan inbox without decks isn't made (consent 3 includes decks); if it were, it would get the reading tools only.
    const planOnly = await testHandler({ deck: null, plan: testPlanWriter(decks.clock) });
    for (const [handle, tools] of [
      [decks.handle, [...READING, "send_flashcards"]],
      [reading.handle, READING],
      [planOnly.handle, READING],
    ] as const) {
      const refused = errorOf(await callTool(handle, "update_study_plan", { share: "60" }));
      expect(refused).toEqual({ code: "invalid_argument", message: 'There is no tool "update_study_plan".', hint: `Tools: ${tools.join(", ")}.` });
    }
  });
});
