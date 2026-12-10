import { describe, expect, it } from "vitest";
import { editDistance, parseSnippet, searchDocuments, updateSearchIndex, type SearchIndex } from "./search";
import { B110_FOLDER, createHarness, createMemorySearchIndex, oneCourse, pdf, type Harness, type PageItem } from "./testing";

const file = (ref: string, title: string, props = ["pdf", "1.2 MB", "12. Okt 2026, 09:31"]): PageItem => ({ ref, type: "file", title, props });

/** B110 with slides and a sheet as PDFs with text, a scan without text, and a large file that waits for a tap. */
async function world(): Promise<{ h: Harness; index: SearchIndex }> {
  const h = createHarness();
  oneCourse(h, [
    file("1001", "Folien Kapitel 3"),
    file("1002", "Übungsblatt Elastizität"),
    file("1003", "Scan Klausur"),
    file("1004", "Aufzeichnung Elastizität", ["mp4", "600 MB", "12. Okt 2026, 09:31"]),
  ]);
  h.ilias.files.set("1001", pdf("Kosten und Erlöse", "Die Grenzkosten steigen mit der Menge", "Elastizität der Nachfrage"));
  h.ilias.files.set("1002", pdf("Aufgabe 1: Berechnen Sie die Elastizität"));
  h.ilias.files.set("1003", "image only");
  await h.sync();
  const index = createMemorySearchIndex();
  await updateSearchIndex({ store: h.store, index, pageTexts: h.pageTexts, clock: h.clock, budgetMs: 60_000 });
  return { h, index };
}

const summary = async (h: Harness, index: SearchIndex, query: string) => {
  const result = await searchDocuments(h.store, index, query);
  if (result.kind !== "ok") return result.kind;
  return result.hits.map((hit) => [hit.documentId, hit.titleMatch, hit.pages.map((page) => page.page)]);
};

describe("searchDocuments", () => {
  it("finds a word inside longer words, ignoring case and diacritics, and marks it in the snippet", async () => {
    const { h, index } = await world();
    expect(await summary(h, index, "kosten")).toEqual([["1001", false, [1, 2]]]);
    const result = await searchDocuments(h.store, index, "GRENZKOSTEN");
    const snippet = result.kind === "ok" ? result.hits[0]?.pages[0]?.snippet : null;
    expect(snippet && snippet.marks.map(([from, to]) => snippet.text.slice(from, to))).toEqual(["Grenzkosten"]);
    expect(await summary(h, index, "elastizitat nachfrage")).toEqual([["1001", false, [3]]]);
  });

  it("puts matches in the title first, also of files without text or not downloaded", async () => {
    const { h, index } = await world();
    expect(await summary(h, index, "Elastizität")).toEqual([
      ["1002", true, [1]],
      ["1004", true, []],
      ["1001", false, [3]],
    ]);
    expect(await summary(h, index, "klausur")).toEqual([["1003", true, []]]);
  });

  it("searches for the nearest word when one occurs nowhere, and says so", async () => {
    const { h, index } = await world();
    const result = await searchDocuments(h.store, index, "Elastizitt");
    expect(result.kind === "ok" && [result.corrected, result.hits.map((hit) => hit.documentId)]).toEqual([
      [{ term: "elastizitt", word: "elastizitat" }],
      ["1002", "1004", "1001"],
    ]);
    expect(await summary(h, index, "Quantenphysik")).toEqual([]);
    expect(await summary(h, index, "ab")).toBe("too-short");
  });

  it("says how many documents and pages it found beyond those it shows", async () => {
    const h = createHarness();
    const waiting = ["pdf", "600 MB", "12. Okt 2026, 09:31"];
    oneCourse(h, [file("1001", "Skript"), ...Array.from({ length: 52 }, (_, i) => file(String(2001 + i), `Markt ${i + 1}`, waiting))]);
    h.ilias.files.set("1001", pdf(...Array.from({ length: 7 }, (_, i) => `Seite ${i + 1} über den Markt`)));
    await h.sync();
    const index = createMemorySearchIndex();
    await updateSearchIndex({ store: h.store, index, pageTexts: h.pageTexts, clock: h.clock, budgetMs: 60_000 });
    const markt = await searchDocuments(h.store, index, "markt");
    expect(markt.kind === "ok" && [markt.hits.length, markt.more, markt.complete]).toEqual([50, 3, true]);
    const seite = await searchDocuments(h.store, index, "seite");
    expect(seite.kind === "ok" && seite.hits.map((hit) => [hit.pages.length, hit.pageCount])).toEqual([[5, 7]]);
  });

  it("indexes new downloads newest first within its budget, and drops files that are gone", async () => {
    const h = createHarness();
    oneCourse(h, [file("1001", "Eins"), file("1002", "Zwei")]);
    h.ilias.files.set("1001", pdf("Erste Seite"));
    h.ilias.files.set("1002", pdf("Zweite Seite"));
    await h.sync();
    const index = createMemorySearchIndex();
    const tick = { ...h.clock, now: () => h.clock.now() };
    const pageTexts = async (path: string) => {
      h.clock.advance(1_000);
      return h.pageTexts(path);
    };
    expect(await updateSearchIndex({ store: h.store, index, pageTexts, clock: tick, budgetMs: 500 })).toEqual({ indexed: 1, pending: 1 });
    const waiting = await searchDocuments(h.store, index, "seite");
    expect(waiting.kind === "ok" && waiting.unindexed).toBe(1);
    expect(await updateSearchIndex({ store: h.store, index, pageTexts, clock: tick, budgetMs: 60_000 })).toEqual({ indexed: 1, pending: 0 });
    // The student deletes a file in the Files app; the next sync notices, the next update drops it from the index.
    h.fs.files.delete(`${B110_FOLDER}/B110 Eins.pdf`);
    await h.sync();
    await updateSearchIndex({ store: h.store, index, pageTexts, clock: tick, budgetMs: 60_000 });
    expect([...(await index.versions()).keys()]).toEqual(["1002"]);
  });
});

describe("helpers", () => {
  it("counts a swap of neighbours as one edit and stops past the limit", () => {
    expect(editDistance("regresion", "regression", 2)).toBe(1);
    expect(editDistance("elastiziät", "elastizitä", 2)).toBe(1);
    expect(editDistance("kosten", "matrix", 2)).toBe(3);
  });

  it("turns marked text into text and ranges", () => {
    expect(parseSnippet("Die \u0002Grenzkosten\u0003 und \u0002Kosten\u0003")).toEqual({ text: "Die Grenzkosten und Kosten", marks: [[4, 15], [20, 26]] });
  });
});
