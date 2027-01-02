import { describe, expect, it } from "vitest";
import { searchDocuments, updateSearchIndex } from "./search";
import { syncDocuments } from "./sync";
import {
  B110_FOLDER,
  createHarness,
  createMemorySearchIndex,
  oneCourse,
  pdf,
  serve,
  type Harness,
  type PageItem,
} from "./testing";
import { documentPath, loadTree } from "./tree";

/** The index over the app's starts: each start has its own `tried`, the stored index stays. */
function indexing(h: Harness, pageTexts: Harness["pageTexts"] | ((path: string) => Promise<string[]>) = h.pageTexts) {
  const index = createMemorySearchIndex();
  const start = (tried = new Set<string>()) => {
    return () => updateSearchIndex({ store: h.store, index, pageTexts, clock: h.clock, budgetMs: 60_000, tried });
  };
  return { index, start };
}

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
    const { index, start } = indexing(h);
    const update = start();
    await update();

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
    await update();
    expect([...(await index.versions()).keys()]).toEqual(["1002"]);
  });
});

describe("updateSearchIndex", () => {
  it("ends when a PDF has no path: its folder moved into one it held (bug: pending for good, and the app's loop with it)", async () => {
    const h = createHarness();
    const folder = (ref: string, title: string): PageItem => ({ ref, type: "fold", title });
    oneCourse(h, [folder("30", "Semester")]);
    serve(h, "30", "fold", [folder("20", "Folien")]);
    serve(h, "20", "fold", [folder("21", "Kapitel")]);
    serve(h, "21", "fold", [file("1001", "Skript")]);
    h.ilias.files.set("1001", pdf("Grenzkosten"));
    // As in the background, where files load but none is read for the search.
    await h.sync();
    // The teacher puts "Kapitel" in the place of "Folien" and "Folien" into it; the student opens "Kapitel" before the folder above
    // both is due again.
    serve(h, "30", "fold", [folder("21", "Kapitel")]);
    serve(h, "21", "fold", [file("1001", "Skript"), folder("20", "Folien")]);
    serve(h, "20", "fold", []);
    h.clock.advance(30 * 60_000);
    await syncDocuments({ ...h, budget: { ms: 600_000 }, attention: { opened: new Set(["21"]), today: new Set() } });
    const tree = await loadTree(h.store);
    expect(tree.documents.get("1001")?.sha256).toEqual(expect.any(String));
    expect(documentPath(tree, "1001")).toBeNull();

    const { index, start } = indexing(h);
    expect(await start()()).toEqual({ indexed: 0, pending: 0 });
    // Still found by its title, and no screen says that it is being read.
    expect(await searchDocuments(h.store, index, "Skript")).toMatchObject({
      hits: [{ documentId: "1001", titleMatch: true }],
      unindexed: 0,
    });
  });

  it("reads a PDF whose reading failed once more at the next start (bug: without text until the file changed)", async () => {
    const h = createHarness();
    oneCourse(h, [file("1001", "Skript"), file("1002", "Kaputt")]);
    h.ilias.files.set("1001", pdf("Grenzkosten"));
    h.ilias.files.set("1002", "no PDF");
    await h.sync();
    h.pageTexts.calls.length = 0;
    let crashes = true;
    const { index, start } = indexing(h, async (path) => {
      const texts = await h.pageTexts(path);
      if (crashes || texts === "unavailable") throw new Error("the reader crashed");
      return [...texts];
    });
    const first = start();
    expect(await first()).toEqual({ indexed: 2, pending: 0 });
    expect(await searchDocuments(h.store, index, "Grenzkosten")).toMatchObject({ hits: [], unindexed: 0 });
    crashes = false;
    expect(await first()).toEqual({ indexed: 0, pending: 0 });
    expect(h.pageTexts.calls).toHaveLength(2);

    const second = start();
    expect((await second()).pending).toBe(0);
    expect(await searchDocuments(h.store, index, "Grenzkosten")).toMatchObject({ hits: [{ documentId: "1001" }] });
    // The one that fails each time is read once per start, the other never again.
    await second();
    expect(h.pageTexts.calls).toHaveLength(4);
    await start()();
    expect(h.pageTexts.calls.slice(4)).toEqual([expect.stringContaining("Kaputt")]);
  });
});
