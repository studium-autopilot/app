import { describe, expect, it } from "vitest";
import { searchDocuments, updateSearchIndex } from "./search";
import { B110_FOLDER, createHarness, createMemorySearchIndex, oneCourse, pdf, type PageItem } from "./testing";

const file = (ref: string, title: string, props = ["pdf", "1.2 MB", "12. Okt 2026, 09:31"]): PageItem => ({
  ref,
  type: "file",
  title,
  props,
});

describe("searchDocuments", () => {
  it("matches titles first, finds folded substrings with snippets and typos, and drops deleted files", async () => {
    const h = createHarness();
    oneCourse(h, [
      file("1001", "Folien Kapitel 3"),
      file("1002", "Übungsblatt Elastizität"),
      file("1004", "Aufzeichnung Elastizität", ["mp4", "600 MB", "12. Okt 2026, 09:31"]),
    ]);
    h.ilias.files.set("1001", pdf("Kosten und Erlöse", "Die Grenzkosten steigen", "Elastizität der Nachfrage"));
    h.ilias.files.set("1002", pdf("Aufgabe 1: Berechnen Sie die Elastizität"));
    await h.sync();
    const index = createMemorySearchIndex();
    await updateSearchIndex({ store: h.store, index, pageTexts: h.pageTexts, clock: h.clock, budgetMs: 60_000 });

    const hits = async (q: string) => {
      const r = await searchDocuments(h.store, index, q);
      return r.kind === "ok"
        ? r.hits.map((hit) => [hit.documentId, hit.titleMatch, hit.pages.map((p) => p.page)])
        : r.kind;
    };
    expect(await hits("Elastizität")).toEqual([
      ["1002", true, [1]],
      ["1004", true, []],
      ["1001", false, [3]],
    ]);
    expect(await hits("elastizitat nachfrage")).toEqual([["1001", false, [3]]]);
    expect(await hits("ab")).toBe("too-short");
    const typo = await searchDocuments(h.store, index, "Elastizitt");
    expect(typo.kind === "ok" && typo.corrected).toEqual([{ term: "elastizitt", word: "elastizitat" }]);

    h.fs.files.delete(`${B110_FOLDER}/B110 Folien Kapitel 3.pdf`);
    await h.sync();
    await updateSearchIndex({ store: h.store, index, pageTexts: h.pageTexts, clock: h.clock, budgetMs: 60_000 });
    expect([...(await index.versions()).keys()]).toEqual(["1002"]);
  });
});
