/** Core search_documents / read_document tool exposure, search, paging, sanitization and access limits. */
import { describe, expect, it } from "vitest";
import type { LinkRecord, TextStore } from "../store";
import { callTool, errorOf, fixedClock, nodePlatform, request, TEST_KEY, TEST_LINK, testHandler } from "../testing";
import { DECK_INSTRUCTIONS } from "../text";
import { MAX_RESULT_BYTES } from "../tools/result";
import { readBudget } from "./readBudget";
import { textCallLimiter, textLoader, TEXT_CALLS_PER_DAY } from "./textAccess";
import { longPages, packBytes, storedText, textLoad, TEXT_SOURCES } from "./testing";
import { TEXT_INSTRUCTIONS, TEXT_NEXT } from "./toolText";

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
const names = (result: Record<string, unknown>) => (result.tools as { name: string }[]).map((t) => t.name);
const value = (result: Awaited<ReturnType<typeof callTool>>) => {
  if (result.isError) throw new Error(result.content[0]?.text);
  return result.structuredContent as Record<string, unknown>;
};

describe("text tools exposure and errors", () => {
  it("appends read-only text tools and instructions only when a pack exists", async () => {
    const without = await testHandler();
    expect(errorOf(await callTool(without.handle, "search_documents", { query: "lagrange" })).message).toBe(
      'There is no tool "search_documents".',
    );
    const withText = await testHandler({ text: await textLoad() });
    const list = await legacy(withText.handle, "tools/list");
    expect(names(list).slice(-2)).toEqual(["search_documents", "read_document"]);
    expect(
      (list.tools as { annotations: { readOnlyHint: boolean } }[]).slice(-2).every((t) => t.annotations.readOnlyHint),
    ).toBe(true);
    expect((await legacy(withText.handle, "initialize")).instructions).toBe(DECK_INSTRUCTIONS + TEXT_INSTRUCTIONS);
  });

  it("maps missing, unreadable and limited text loads to tool errors", async () => {
    for (const [load, code] of [
      [{ kind: "none" }, "not_available"],
      [{ kind: "unreadable" }, "not_available"],
      [{ kind: "limited", retryAfter: 120 }, "rate_limited"],
    ] as const) {
      const { handle } = await testHandler({ text: async () => load });
      expect(errorOf(await callTool(handle, "read_document", { document: "9001" })).code).toBe(code);
    }
  });
});

describe("search_documents and read_document", () => {
  it("lists newest first, ranks multi-word/title prefix hits, filters by module, and reports unmatched words", async () => {
    const { handle } = await testHandler({ text: await textLoad() });
    const listed = value(await callTool(handle, "search_documents", {}));
    expect((listed.documents as { document: string }[]).map((r) => r.document)).toEqual(["9001", "9002", "9003"]);
    const found = value(await callTool(handle, "search_documents", { query: "Lagrange Erwartungswert Varianz" }));
    expect((found.results as { document: string }[]).map((r) => r.document)).toEqual(["9002", "9001"]);
    const byTitle = value(await callTool(handle, "search_documents", { query: "Übungsblatt 2" }));
    expect((byTitle.results as { document: string; in_title?: boolean }[])[0]).toMatchObject({
      document: "9002",
      in_title: true,
    });
    const none = value(await callTool(handle, "search_documents", { query: "funktion" }));
    expect(none).toMatchObject({ not_found: ["funktion…"], results: [], next: TEXT_NEXT.notFound });
    expect(errorOf(await callTool(handle, "search_documents", { query: "a ." })).code).toBe("invalid_argument");
  });

  it("reads sanitized pages, enforces byte cap with next_page, and rejects unknown doc/page", async () => {
    const { handle } = await testHandler({ text: await textLoad() });
    const read = value(await callTool(handle, "read_document", { document: "9001", from_page: 2 }));
    const pages = read.text as { page: number; text: string }[];
    expect(pages.map((p) => p.page)).toEqual([2, 3, 4]);
    expect(pages[2]?.text).not.toContain("https://");
    expect(errorOf(await callTool(handle, "read_document", { document: "nope" })).code).toBe("invalid_argument");

    const long = { ...(TEXT_SOURCES[0] as (typeof TEXT_SOURCES)[number]), pages: longPages(60, 600) };
    const paged = await callTool((await testHandler({ text: await textLoad([long]) })).handle, "read_document", {
      document: "9001",
    });
    expect(new TextEncoder().encode(paged.content[0]?.text ?? "").length).toBeLessThanOrEqual(MAX_RESULT_BYTES);
    expect(value(paged).next_page).toBeGreaterThan(1);
  });
});

describe("textLoader access and budgets", () => {
  const link = { id: TEST_LINK, textAt: 1, textBytes: 0 } as LinkRecord;

  it("opens under K, rejects wrong key, enforces per-link calls and global R2 read budget", async () => {
    const bytes = await packBytes();
    const okStore = { get: async () => storedText(bytes), reserveReads: async () => true } as unknown as TextStore;
    const load = textLoader({
      text: okStore,
      platform: nodePlatform(),
      clock: fixedClock(),
      key: TEST_KEY,
      link: { ...link, textBytes: bytes.length },
      calls: textCallLimiter(),
      reads: readBudget(),
    });
    expect((await load()).kind).toBe("ok");
    for (let i = 1; i < TEXT_CALLS_PER_DAY; i++) await load();
    expect((await load()).kind).toBe("limited");

    const wrongKey = textLoader({
      text: okStore,
      platform: nodePlatform(),
      clock: fixedClock(),
      key: new Uint8Array(32).fill(9),
      link,
      calls: textCallLimiter(),
      reads: readBudget(),
    });
    expect((await wrongKey()).kind).toBe("unreadable");

    let reads = 0;
    const spentStore = { get: async () => (++reads, null), reserveReads: async () => false } as unknown as TextStore;
    const spent = textLoader({
      text: spentStore,
      platform: nodePlatform(),
      clock: fixedClock(),
      key: TEST_KEY,
      link,
      calls: textCallLimiter(),
      reads: readBudget(),
    });
    expect((await spent()).kind).toBe("spent");
    expect(reads).toBe(0);
  });
});
