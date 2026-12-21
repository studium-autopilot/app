/** Core D1 plan inbox invariants: sealing under K, acknowledge gate, cross-link isolation, caps, cleanup, D1 dump privacy and the deck-deletion tier. */
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { DECK_DELETES_HEADER, openPlanChange } from "@studium-autopilot/connector/client";
import type { D1Database } from "./d1Store";
import {
  appCall,
  connectedStudent,
  dumpOf,
  json,
  mcpCall,
  platform,
  secondConnection,
  testDatabase,
  testServer,
  toolCall,
  type TestServer,
  type TestStudent,
} from "./testing";
import { outcome, planShown, planStudent, tick, writePlan } from "./testingPlan";

let raw: D1Database;
let dispose: () => Promise<void>;
beforeAll(async () => ({ db: raw, dispose } = await testDatabase()));
afterAll(() => dispose());

let server: TestServer;
beforeEach(() => {
  server = testServer(raw);
});

const DAY_MS = 86_400_000;
const student = (fresh = false) => planStudent(server, fresh);
const write = (who: TestStudent, args: Record<string, unknown>) => writePlan(server, who, args);
const shown = (who: TestStudent) => planShown(server, who.link);
const rowsOf = async (linkId: string) =>
  ((await raw.prepare("SELECT COUNT(*) AS n FROM plan_inbox WHERE link_id = ?").bind(linkId).first()) as { n: number })
    .n;

describe("D1 plan inbox", () => {
  it("hides changes of unacknowledged connections, serves sealed payload opening with K, and deletes on take", async () => {
    const one = await student(true);
    expect(outcome(await write(one, { module: "S100", understood: "3.2, 1", share: 60 }))).toBe("queued");
    const id = (
      (await raw.prepare("SELECT id FROM plan_inbox WHERE link_id = ?").bind(one.link.id).first()) as { id: string }
    ).id;
    expect(await shown(one)).toEqual([]);
    expect((await appCall(server, one.link, "GET", `/v1/plan/${id}`)).status).toBe(404);
    expect((await appCall(server, one.link, "POST", `/v1/link/grant/${one.grant}/acknowledge`)).status).toBe(204);
    const got = await appCall(server, one.link, "GET", `/v1/plan/${id}`);
    expect(got.status).toBe(200);
    const opened = await openPlanChange(
      platform,
      one.link.key,
      one.link.id,
      id,
      new Uint8Array(Buffer.from(String(json(got).sealed), "base64url")),
    );
    expect(opened.kind === "ok" && opened.change).toEqual({
      v: 1,
      module: "S100",
      semester: "WS 2026/27",
      understood: ["3/3.2", "1"],
      share: 60,
    });
    expect([
      (await appCall(server, one.link, "DELETE", `/v1/plan/${id}`)).status,
      (await appCall(server, one.link, "DELETE", `/v1/plan/${id}`)).status,
    ]).toEqual([204, 404]);
  });

  it("isolates links, blocks unannounced links, enforces 5-waiting cap and cleans up on Trennen/unlink/expiry", async () => {
    const decksOnly = await connectedStudent(server);
    expect((await appCall(server, decksOnly.link, "GET", "/v1/plan/AAAAAAAAAAAAAAAAAAAAAA")).status).toBe(404);

    const one = await student();
    const other = await student();
    const two = await secondConnection(server, one);
    for (let i = 0; i < 5; i++) expect(outcome(await write(i % 2 ? two : one, tick(i)))).toBe("queued");
    expect(outcome(await write(two, tick(5)))).toBe("changes_waiting");

    const [listed] = (await shown(one)) ?? [];
    expect((await appCall(server, other.link, "GET", `/v1/plan/${listed!.id}`)).status).toBe(404);
    expect((await appCall(server, other.link, "DELETE", `/v1/plan/${listed!.id}`)).status).toBe(404);

    expect((await appCall(server, one.link, "DELETE", `/v1/link/grant/${one.grant}`)).status).toBe(204);
    expect((await shown(one))?.every((e) => e.connection === two.grant)).toBe(true);
    server.advance(7 * DAY_MS);
    expect(await shown(one)).toEqual([]);
    expect((await server.connector.sweep()).planChanges).toBeGreaterThanOrEqual(1);
    expect(await rowsOf(one.link.id)).toBe(0);
  });

  it("holds no plaintext chapter id, module, semester or share in D1", async () => {
    const one = await student();
    await write(one, { module: "B180", understood: "k7f3/p2x9, r2d5", not_understood: "t9w1", share: 80 });
    const dump = await dumpOf(raw, ["plan_inbox", "links"]);
    for (const marker of [
      '"module":"B180"',
      '"semester":"WS 2026/27"',
      '"k7f3/p2x9"',
      '"notUnderstood":["t9w1"]',
      '"share":80',
    ]) {
      expect(dump).not.toContain(marker);
    }
  });

  it("lists delete_flashcards only while the app announces deck deletions, kept in the plan column", async () => {
    const one = await student();
    const tools = async () =>
      (
        json(await mcpCall(server, one.access, { jsonrpc: "2.0", id: 1, method: "tools/list", params: {} })).result as {
          tools: { name: string }[];
        }
      ).tools.map((tool) => tool.name);
    const level = async () =>
      ((await raw.prepare("SELECT plan FROM links WHERE id = ?").bind(one.link.id).first()) as { plan: number }).plan;
    expect([await level(), (await tools()).includes("delete_flashcards")]).toEqual([1, false]);
    const deleting = { ...one.link, app: { ...one.link.app, [DECK_DELETES_HEADER]: "1" } };
    expect((await appCall(server, deleting, "GET", "/v1/link")).status).toBe(200);
    expect([await level(), (await tools()).at(-1)]).toEqual([2, "delete_flashcards"]);
    // The plan rows the test uploads carry no deck ids (an app before consent 6): nothing is queued.
    const answer = json(await toolCall(server, one.access, "delete_flashcards", { decks: "deck-a1" })).result as {
      content: { text: string }[];
      isError?: boolean;
    };
    expect([answer.isError, (JSON.parse(answer.content[0]!.text) as { error: { code: string } }).error.code]).toEqual([
      true,
      "not_available",
    ]);
    expect(await rowsOf(one.link.id)).toBe(0);
    // An app that no longer says it (an older build installed over it) takes the tool back; the plan stays.
    expect((await appCall(server, one.link, "GET", "/v1/link")).status).toBe(200);
    expect([
      await level(),
      (await tools()).includes("delete_flashcards"),
      (await tools()).includes("update_study_plan"),
    ]).toEqual([1, false, true]);
  });
});
