/**
 * Which tokens get the plan inbox (`access.ts`), and so `update_study_plan` (`registry.ts`): only those of a link whose app
 * announced it applies Lernplan changes, on a store that keeps them. And what the inbox keeps is sealed: nothing of the change, the
 * module or the semester is readable at rest (on D1: `apps/connector`'s dump test).
 */
import { describe, expect, it } from "vitest";
import { grantAuthenticator } from "../access";
import { issueTokens } from "../oauth/grantTokens";
import type { ConnectorStore, GrantRecord, LinkRecord } from "../store";
import { callTool, demoSnapshotAt, fixedClock, nodePlatform, recordOf, testHandler } from "../testing";
import { PERSONAL } from "../tools/registry";
import { memoryPlanInbox, seededPlatform, testPlanWriter, withPlanRows } from "./testing";

const platform = nodePlatform();
const LINK = "link-aaaaaaaaaaaaaaaaa";
const GRANT = "grant-aaaaaaaaaaaaaaaa";

async function accessOf(link: Partial<LinkRecord>, plans: boolean) {
  const clock = fixedClock();
  const now = clock.now();
  const key = platform.crypto.randomBytes(32);
  const issued = await issueTokens(platform, { id: GRANT, scope: "read" }, key, null, now);
  const grant = { id: GRANT, linkId: LINK, resource: "https://x.example/mcp", endedAt: null, tokens: issued.tokens } as GrantRecord;
  const record = { id: LINK, snapshot: null, uploadedAt: null, checkedAt: null, decks: true, ...link } as LinkRecord;
  const store = { grantWithLink: async () => ({ grant, link: record }), inbox: {}, ...(plans ? { plans: memoryPlanInbox().store } : {}) } as unknown as ConnectorStore;
  return grantAuthenticator({ store, platform, clock }).authenticate(issued.response.access_token, "https://x.example/mcp");
}

const toolNames = (access: Awaited<ReturnType<typeof accessOf>>) => PERSONAL.endpoint(access).tools.map((tool) => tool.name);

describe("the plan inbox of a token", () => {
  it("is there only for a link that announced it, on a store that keeps it, and brings update_study_plan", async () => {
    const planned = await accessOf({ plan: true }, true);
    expect(planned?.plan).toBeDefined();
    expect(toolNames(planned).at(-1)).toBe("update_study_plan");
    for (const [link, plans] of [[{ plan: false }, true], [{}, true], [{ plan: true }, false]] as const) {
      const access = await accessOf(link, plans);
      expect([access?.plan, toolNames(access).length], JSON.stringify([link, plans])).toEqual([undefined, 9]);
    }
  });
});

describe("what the plan inbox keeps", () => {
  // Random bytes from a fixed sequence: with Node's, an id or the sealed bytes held "80" now and then (`\u0018` before a "0").
  it("holds nothing readable of the change: no module, semester, chapter id or title", async () => {
    const inbox = memoryPlanInbox();
    const plan = testPlanWriter(fixedClock(), inbox.store, undefined, seededPlatform());
    const { handle } = await testHandler({ load: { kind: "ok", record: recordOf(withPlanRows(await demoSnapshotAt())) }, plan });
    expect((await callTool(handle, "update_study_plan", { module: "S100", understood: "3.2, 4", not_understood: "Testkapitel" })).isError).toBe(true);
    expect((await callTool(handle, "update_study_plan", { module: "S100", understood: "3.2, 4", share: "80" })).isError).toBeUndefined();
    const dump = inbox.entries.map((entry) => JSON.stringify({ ...entry, sealed: String.fromCharCode(...entry.sealed) })).join("\n");
    expect(inbox.entries).toHaveLength(1);
    for (const plain of ["S100", "WS 2026/27", "3/3.2", "understood", "share", "80", "Testkapitel"]) expect(dump, plain).not.toContain(plain);
  });
});
