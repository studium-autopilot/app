/**
 * The text tools on `/mcp` (docs/connector.md › Document text): offered only to a token whose link stored a text pack, after its
 * tier's tools and with its sentences after the instructions, the tier itself byte for byte as before (the tiers' goldens); what
 * they answer, cleaned and within the byte cap; and what a link without a readable pack is told.
 */
import { describe, expect, it } from "vitest";
import { testPlanWriter } from "../plan/testing";
import { MAX_RESULT_BYTES } from "../tools/result";
import { DECK_INSTRUCTIONS, INSTRUCTIONS } from "../text";
import { callTool, demoSnapshotAt, errorOf, request, testHandler } from "../testing";
import { readBudget } from "./readBudget";
import { textCallLimiter, textLoader, TEXT_CALLS_PER_DAY } from "./textAccess";
import { longPages, packBytes, storedText, textLoad, TEXT_SOURCES } from "./testing";
import { buildTextPack } from "./buildTextPack";
import { openTextPack } from "./readTextPack";
import { TEXT_INSTRUCTIONS, TEXT_NEXT } from "./toolText";
import { nodePlatform, TEST_KEY, TEST_LINK, fixedClock } from "../testing";
import type { LinkRecord, TextStore } from "../store";

type Handle = Awaited<ReturnType<typeof testHandler>>["handle"];

const legacy = async (handle: Handle, method: string) => {
  const response = await handle(request({ headers: { authorization: "Bearer test", "mcp-protocol-version": "2025-06-18" }, body: { jsonrpc: "2.0", id: 1, method, params: {} } }));
  return (JSON.parse(response.body) as { result: Record<string, unknown> }).result;
};
const names = (result: Record<string, unknown>) => (result.tools as { name: string }[]).map((tool) => tool.name);
const value = (result: Awaited<ReturnType<typeof callTool>>) => {
  if (result.isError) throw new Error(result.content[0]?.text);
  return result.structuredContent as Record<string, unknown>;
};

describe("which tokens get the text tools", () => {
  it("adds search_documents and read_document after each tier's tools, and its sentence after the instructions", async () => {
    const text = await textLoad();
    for (const [options, instructions] of [
      [{ deck: null }, INSTRUCTIONS],
      [{}, DECK_INSTRUCTIONS],
      [{ plan: testPlanWriter(fixedClock()) }, DECK_INSTRUCTIONS],
    ] as const) {
      const without = await legacy((await testHandler(options)).handle, "tools/list");
      const withText = await legacy((await testHandler({ ...options, text })).handle, "tools/list");
      expect(names(withText)).toEqual([...names(without), "search_documents", "read_document"]);
      expect(JSON.stringify((withText.tools as unknown[]).slice(0, -2))).toBe(JSON.stringify(without.tools));
      expect((await legacy((await testHandler({ ...options, text })).handle, "initialize")).instructions).toBe(instructions + TEXT_INSTRUCTIONS);
    }
  });

  it("advertises the text tools as pinned, read-only", async () => {
    const list = await legacy((await testHandler({ text: await textLoad() })).handle, "tools/list");
    const tools = (list.tools as { name: string; annotations: { readOnlyHint: boolean } }[]).slice(-2);
    expect(tools.every((tool) => tool.annotations.readOnlyHint)).toBe(true);
    await expect(`${JSON.stringify(tools, null, 1)}\n`).toMatchFileSnapshot("../tools/golden/text-tools.json");
  });

  it("answers a text tool as one it doesn't have for a link without a pack", async () => {
    const { handle } = await testHandler();
    expect(errorOf(await callTool(handle, "search_documents", { query: "lagrange" })).message).toBe('There is no tool "search_documents".');
  });

  it("says when the pack is missing, can't be read, or the link's day of calls is spent", async () => {
    for (const [load, code] of [
      [{ kind: "none" }, "not_available"],
      [{ kind: "unreadable" }, "not_available"],
      [{ kind: "limited", retryAfter: 120 }, "rate_limited"],
    ] as const) {
      const { handle } = await testHandler({ text: async () => load });
      expect(errorOf(await callTool(handle, "read_document", { document: "9001" })).code).toBe(code);
    }
    const replaced = await testHandler({ text: await textLoad(TEXT_SOURCES, { replaced: true }) });
    expect(errorOf(await callTool(replaced.handle, "search_documents", { query: "lagrange" })).code).toBe("not_available");
  });
});

describe("search_documents", () => {
  it("lists the documents newest first without a query, with as_of from the pack", async () => {
    const { handle } = await testHandler({ text: await textLoad() });
    const listed = value(await callTool(handle, "search_documents", {}));
    expect((listed.documents as { document: string }[]).map((row) => row.document)).toEqual(["9001", "9002", "9003"]);
    expect(listed.as_of).toEqual({ source: "document text", built: "2026-11-16T13:00+01:00", uploaded: "2026-11-16T13:05+01:00" });
  });

  it("finds words by their start, ranks pages with more of them first, and filters by module code or name", async () => {
    const { handle } = await testHandler({ text: await textLoad() });
    const found = value(await callTool(handle, "search_documents", { query: "Lagrange Erwartungswert Varianz" }));
    // 9002's first page has two of the words; ties keep the pack's order (newest first).
    expect((found.results as { document: string; on_pages: number[]; matched: string }[]).map((row) => [row.document, row.on_pages, row.matched])).toEqual([
      ["9002", [1, 2], "2 of 3"],
      ["9001", [2], "1 of 3"],
    ]);
    expect(found.words).toEqual(["lagrange…", "erwartungswert…", "varianz…"]);
    const byCode = value(await callTool(handle, "search_documents", { query: "lagrange", module: "s 100" }));
    expect((byCode.results as { document: string }[]).map((row) => row.document)).toEqual(["9001"]);
    // A name the pack doesn't know is looked up in the snapshot's catalog, as other tools do.
    const snapshot = await demoSnapshotAt();
    const named = snapshot.modules.find((module) => module.code === "B180");
    expect(named).toBeDefined();
    const byName = value(await callTool(handle, "search_documents", { query: "lagrange", module: named?.name.split(" ")[0] ?? "" }));
    expect((byName.results as { document: string }[]).map((row) => row.document)).toEqual(["9002"]);
    expect(errorOf(await callTool(handle, "search_documents", { module: "Quantenphysik" })).code).toBe("unknown_module");
  });

  it("names the words no document begins with and says how compounds match, also beside results", async () => {
    const { handle } = await testHandler({ text: await textLoad() });
    // "funktion" is only the end of "Lagrangefunktion": a compound matches by its first part only.
    const none = value(await callTool(handle, "search_documents", { query: "funktion" }));
    expect(none).toMatchObject({ words: ["funktion…"], not_found: ["funktion…"], results: [], next: TEXT_NEXT.notFound });
    const some = value(await callTool(handle, "search_documents", { query: "Lagrange Elastizität" }));
    expect(some.not_found).toEqual(["elastizitat…"]);
    expect((some.results as { document: string }[]).map((row) => row.document)).toEqual(["9001", "9002"]);
    // A word another module's document has is no word "not found", only no result there.
    const elsewhere = value(await callTool(handle, "search_documents", { query: "varianz", module: "S100" }));
    expect(elsewhere).toMatchObject({ results: [] });
    expect(elsewhere.not_found).toBeUndefined();
    expect(elsewhere.next).toBeUndefined();
    const found = value(await callTool(handle, "search_documents", { query: "lagrange" }));
    expect(found.not_found).toBeUndefined();
    expect(found.next).toBeUndefined();
  });

  it("finds a document by the words of its title or folder, which its pages may not have, beside the page hits", async () => {
    const { handle } = await testHandler({ text: await textLoad() });
    const search = async (query: string) => value(await callTool(handle, "search_documents", { query }));
    const rows = (found: Record<string, unknown>) =>
      (found.results as { document: string; matched: string; in_title?: boolean; on_pages: number[] }[]).map((row) => [row.document, row.matched, row.in_title ?? false, row.on_pages]);
    // "Übungsblatt" is only in 9002's title, "Übungen" only in its folder: found, and no word "not found".
    const sheet = await search("Übungsblatt 2");
    expect(rows(sheet)).toEqual([["9002", "1 of 1", true, []]]);
    expect([sheet.not_found, sheet.next]).toEqual([undefined, undefined]);
    expect(rows(await search("Übungen"))).toEqual([["9002", "1 of 1", true, []]]);
    // A document counts its title's and its best page's words together and keeps its pages, that page first.
    expect(rows(await search("Optimierung Lagrangefunktion"))).toEqual([
      ["9001", "2 of 2", true, [2, 1]],
      ["9002", "1 of 2", false, [2]],
    ]);
  });

  it("says in next what left_out means, beside the other hints, and nothing of it when none is left out", async () => {
    // The newest two fit the cap; the oldest, a long one, doesn't, and the pack leaves it out.
    const sources = [...TEXT_SOURCES.slice(0, 2), { ...(TEXT_SOURCES[2] as (typeof TEXT_SOURCES)[number]), pages: longPages(30) }];
    const platform = nodePlatform();
    const fits = await buildTextPack(platform, TEST_KEY, TEST_LINK, sources.slice(0, 2), { built: Date.UTC(2026, 10, 16, 12) });
    const built = await buildTextPack(platform, TEST_KEY, TEST_LINK, sources, { built: Date.UTC(2026, 10, 16, 12), maxBytes: (fits?.bytes.length ?? 0) + 200 });
    expect(built?.left).toBe(1);
    const stored = storedText(built?.bytes ?? new Uint8Array());
    const text = async () => {
      const pack = await openTextPack(platform, TEST_KEY, TEST_LINK, stored);
      return pack ? ({ kind: "ok", pack } as const) : ({ kind: "unreadable" } as const);
    };
    const { handle } = await testHandler({ text });
    const meaning = "left_out: the 1 oldest document didn't fit the text the app uploads, so it isn't listed or searched here. When nothing was found, say that it couldn't be searched.";
    for (const [args, first] of [
      [{}, null],
      [{ query: "lagrange" }, null],
      [{ query: "Quantenphysik" }, TEXT_NEXT.notFound],
    ] as const) {
      const answer = value(await callTool(handle, "search_documents", args));
      expect([answer.left_out, answer.next]).toEqual([1, first === null ? meaning : `${first} ${meaning}`]);
    }
    const whole = value(await callTool((await testHandler({ text: await textLoad() })).handle, "search_documents", { query: "lagrange" }));
    expect([whole.left_out, whole.next]).toEqual([undefined, undefined]);
  });

  it("refuses a query with nothing to search", async () => {
    const { handle } = await testHandler({ text: await textLoad() });
    expect(errorOf(await callTool(handle, "search_documents", { query: "a ." })).code).toBe("invalid_argument");
  });
});

describe("read_document", () => {
  it("reads pages from from_page, cleaned as any result", async () => {
    const { handle } = await testHandler({ text: await textLoad() });
    const read = value(await callTool(handle, "read_document", { document: "9001", from_page: 2 }));
    expect(read).toMatchObject({ document: "9001", title: "Kapitel 3: Optimierung", module: "S100", pages: 4 });
    const pages = read.text as { page: number; text: string }[];
    expect(pages.map((page) => page.page)).toEqual([2, 3, 4]);
    expect(read.next_page).toBeUndefined();
    // Foreign addresses only as their host, links as their text (`sanitize.ts`).
    expect(pages[2]?.text).not.toContain("https://");
    expect(pages[2]?.text).not.toContain("](");
  });

  it("stays within the byte cap and says where to go on", async () => {
    const long = { ...(TEXT_SOURCES[0] as (typeof TEXT_SOURCES)[number]), pages: longPages(60, 600) };
    const { handle } = await testHandler({ text: await textLoad([long]) });
    const first = await callTool(handle, "read_document", { document: "9001" });
    expect(new TextEncoder().encode(first.content[0]?.text ?? "").length).toBeLessThanOrEqual(MAX_RESULT_BYTES);
    const read = value(first);
    const next = read.next_page as number;
    expect(next).toBeGreaterThan(1);
    expect((read.text as { page: number }[]).at(-1)?.page).toBe(next - 1);
    const then = value(await callTool(handle, "read_document", { document: "9001", from_page: next }));
    expect((then.text as { page: number }[])[0]?.page).toBe(next);
  });

  it("names an unknown document and a page past the end", async () => {
    const { handle } = await testHandler({ text: await textLoad() });
    expect(errorOf(await callTool(handle, "read_document", { document: "nope" })).code).toBe("invalid_argument");
    expect(errorOf(await callTool(handle, "read_document", { document: "9002", from_page: 3 })).message).toBe("The document has 2 pages.");
  });
});

describe("the text access", () => {
  const link = { id: TEST_LINK, textAt: 1, textBytes: 0 } as LinkRecord;

  it("opens the stored pack under K, says none without one, and stops at the link's calls a day", async () => {
    const bytes = await packBytes();
    let stored = true;
    const text = { get: async () => (stored ? storedText(bytes) : null), reserveReads: async () => true } as unknown as TextStore;
    const load = textLoader({ text, platform: nodePlatform(), clock: fixedClock(), key: TEST_KEY, link: { ...link, textBytes: bytes.length }, calls: textCallLimiter(), reads: readBudget() });
    expect((await load()).kind).toBe("ok");
    stored = false;
    expect((await load()).kind).toBe("none");
    for (let call = 2; call < TEXT_CALLS_PER_DAY; call++) await load();
    expect(await load()).toMatchObject({ kind: "limited" });
  });

  it("can't open a pack under another link's key", async () => {
    const bytes = await packBytes();
    const text = { get: async () => storedText(bytes), reserveReads: async () => true } as unknown as TextStore;
    const load = textLoader({ text, platform: nodePlatform(), clock: fixedClock(), key: new Uint8Array(32).fill(9), link, calls: textCallLimiter(), reads: readBudget() });
    expect((await load()).kind).toBe("unreadable");
  });

  it("reads nothing once the day's R2 reads of everyone are spent, and says until when", async () => {
    let reads = 0;
    const get = async () => {
      reads++;
      return null;
    };
    const text = { get, reserveReads: async () => false } as unknown as TextStore;
    const clock = fixedClock();
    const load = textLoader({ text, platform: nodePlatform(), clock, key: TEST_KEY, link, calls: textCallLimiter(), reads: readBudget() });
    expect(await load()).toEqual({ kind: "spent", retryAfter: Math.ceil((86_400_000 - (clock.now() % 86_400_000)) / 1000) });
    expect(reads).toBe(0);
    const { handle } = await testHandler({ text: load });
    expect(errorOf(await callTool(handle, "search_documents", { query: "lagrange" }))).toMatchObject({ code: "rate_limited", message: expect.stringContaining("for all students") });
  });
});
