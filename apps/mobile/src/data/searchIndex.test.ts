import { describe, expect, it } from "vitest";
import { MARK_END, MARK_START } from "@studium-autopilot/uni";
import { openSearchIndex } from "./searchIndex";
import { openNodeDb } from "./testing/nodeDb";

const marked = (snippet: string | undefined) => snippet?.split(MARK_START).join("[").split(MARK_END).join("]");

describe("search index on SQLite", () => {
  it("finds pages by folded words, ranks them and marks the matches", async () => {
    const index = await openSearchIndex(openNodeDb());
    await index.put("f1", "a", ["Kosten und Erlöse", "Die Grenzkosten steigen", "Elastizität der Nachfrage"]);
    await index.put("f2", "b", ["Übung: Grenzkosten, Grenzkosten und noch einmal Grenzkosten"]);
    expect(await index.wordsContaining("kosten", 10)).toEqual(["grenzkosten", "kosten"]);
    expect(await index.wordsOfLength(10, 11, 10)).toEqual(["grenzkosten", "elastizitat"]);
    const pages = await index.pages([["grenzkosten", "kosten"]], 10);
    expect(pages.map((page) => `${page.documentId}:${page.page}`).sort()).toEqual(["f1:1", "f1:2", "f2:1"]);
    expect(marked(pages.find((page) => page.page === 2)?.snippet)).toBe("Die [Grenzkosten] steigen");
    expect((await index.pages([["ubung"], ["grenzkosten"]], 10)).map((page) => page.documentId)).toEqual(["f2"]);
  });

  it("gives a document's first pages and its page count", async () => {
    const index = await openSearchIndex(openNodeDb());
    await index.put("f1", "a", ["Titel", "Gliederung\n1. Einführung", "Märkte"]);
    await index.put("f2", "b", []);
    expect(await index.firstPages("f1", 2)).toEqual(["Titel", "Gliederung\n1. Einführung"]);
    expect(await index.pageCount("f1")).toBe(3);
    expect(await index.allPages("f1")).toEqual(["Titel", "Gliederung\n1. Einführung", "Märkte"]);
    expect(await index.allPages("f9")).toEqual([]);
    expect(await index.pageCount("f2")).toBeNull();
    expect(await index.firstPages("f3", 2)).toEqual([]);
  });

  it("replaces a document's pages with a new version and forgets removed ones", async () => {
    const index = await openSearchIndex(openNodeDb());
    await index.put("f1", "a", ["Matrizen"]);
    await index.put("f2", "b", ["Vektoren"]);
    await index.put("f1", "c", ["Determinanten"]);
    expect(await index.versions()).toEqual(new Map([["f1", "c"], ["f2", "b"]]));
    expect(await index.wordsContaining("matri", 10)).toEqual([]);
    await index.remove("f2");
    expect(await index.pages([["vektoren"]], 10)).toEqual([]);
    await index.clear();
    expect([await index.versions(), await index.wordsContaining("det", 10)]).toEqual([new Map(), []]);
  });

  it("finds nothing for nothing to look for, and never another document's pages", async () => {
    const index = await openSearchIndex(openNodeDb());
    await index.put("f1", "a", ["Titel", "Gliederung"]);
    await index.put("f2", "b", ["Fremde Seite"]);
    expect(await index.pages([], 10)).toEqual([]);
    expect(await index.pages([["titel"], []], 10)).toEqual([]);
    expect(await index.firstPages("f1", 10_005)).toEqual(["Titel", "Gliederung"]);
  });
});
