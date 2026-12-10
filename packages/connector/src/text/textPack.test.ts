import { describe, expect, it } from "vitest";
import { nodePlatform, TEST_KEY, TEST_LINK } from "../testing";
import { buildTextPack, type TextSource } from "./buildTextPack";
import { openTextPack, TEXT_HEAD_BYTES, type StoredText } from "./readTextPack";
import { MAX_SEALED_PART_BYTES, MAX_SEALED_SHARD_BYTES, openPiece, PACK_ID_BYTES, sealPiece, TEXT_HEADER_BYTES } from "./textBlob";
import { readDirectory } from "./textDirectory";

const platform = nodePlatform();

/** Invented words from a fixed seed, so every run builds the same text. */
function words(seed: number, count: number): string {
  let state = seed;
  const out: string[] = [];
  for (let i = 0; i < count; i++) {
    state = (state * 1103515245 + 12345) % 2147483648;
    out.push(`w${(state >> 8) % 5000}x`);
  }
  return out.join(" ");
}

const SOURCES: TextSource[] = [
  {
    id: "4711",
    module: "S100",
    title: "Kapitel 3: Optimierung",
    path: "S100 Mathematik I/Folien/S100 Kapitel 3.pdf",
    changed: "2026-11-20",
    pages: ["Die Lagrangefunktion und ihre Bedingungen", "Ein Beispiel mit Nebenbedingung", "Übungsaufgabe zur Lagrange-Methode", ""],
  },
  {
    id: "4712",
    module: "S200",
    title: "Blatt 2",
    path: "S200 Statistik/Übungen/S200 Blatt 2.pdf",
    changed: null,
    pages: ["Varianz und Erwartungswert", "Die Lagrangefunktion kommt hier nicht vor, aber Varianz schon"],
  },
  { id: "4713", module: null, title: "Leer", path: "Leer.pdf", changed: null, pages: ["", " "] },
];

function stored(bytes: Uint8Array, changed = false): StoredText {
  return {
    size: bytes.length,
    uploaded: 1,
    head: bytes.slice(0, TEXT_HEAD_BYTES),
    read: async (at, length) => (changed ? null : bytes.slice(at, at + length)),
  };
}

async function packOf(sources: readonly TextSource[], maxBytes?: number) {
  const built = await buildTextPack(platform, TEST_KEY, TEST_LINK, sources, { built: 1_000, ...(maxBytes ? { maxBytes } : {}) });
  if (!built) throw new Error("no pack");
  return built;
}

describe("the text pack", () => {
  it("finds words by their start, ranks pages with more of the query first, and leaves out documents without text", async () => {
    const built = await packOf(SOURCES);
    expect(built).toMatchObject({ documents: 2, left: 0 });
    const pack = await openTextPack(platform, TEST_KEY, TEST_LINK, stored(built.bytes));
    if (!pack) throw new Error("not opened");
    const found = await pack.search("Lagrange Varianz", null);
    if (found.kind !== "ok") throw new Error("unreadable");
    expect(found.hits.map((hit) => [hit.document.id, hit.pages, hit.matched])).toEqual([
      ["4712", [2, 1], 2],
      ["4711", [1, 3], 1],
    ]);
    const inModule = await pack.search("lagrange", "S100");
    expect(inModule.kind === "ok" && inModule.hits.map((hit) => hit.document.id)).toEqual(["4711"]);
    // Folded as the app folds: "übung" matches "Übungsaufgabe" on 4711's page 3, and 4712's folder "Übungen".
    const folded = await pack.search("ubung", null);
    expect(folded.kind === "ok" && folded.hits.map((hit) => [hit.document.id, hit.pages, hit.inTitle])).toEqual([
      ["4711", [3], false],
      ["4712", [], true],
    ]);
    // A word no page begins with is named, whatever the module asked for; one a title or folder has is not.
    const partly = await pack.search("Lagrange Quantenphysik", "S100");
    expect(partly.kind === "ok" && partly.unmatched.map((plan) => plan.term)).toEqual(["quantenphysik"]);
    const titled = await pack.search("Statistik Blatt", null);
    expect(titled.kind === "ok" && [titled.unmatched, titled.hits.map((hit) => [hit.document.id, hit.matched, hit.inTitle])]).toEqual([[], [["4712", 2, true]]]);
  });

  it("counts the words a title and a page have together, ahead of newer documents with one of them", async () => {
    // Newest first: a page with one word, a title with the other, then an older sheet with one in its title and one on a page.
    const pack = await openTextPack(platform, TEST_KEY, TEST_LINK, stored((await packOf([
      { id: "1", module: "S100", title: "Kapitel 5", path: "S100/Kapitel 5.pdf", changed: "2026-11-30", pages: ["Die Varianz einer Summe"] },
      { id: "2", module: "S100", title: "Kovarianz-Tabelle", path: "S100/Kovarianz-Tabelle.pdf", changed: "2026-11-28", pages: ["Tabelle"] },
      { id: "3", module: "S100", title: "Übungsblatt 4", path: "S100/Übungen/Blatt 4.pdf", changed: "2026-11-20", pages: ["Aufgabe 1", "Kovarianz und Varianz", "Varianz"] },
    ])).bytes));
    const found = await pack?.search("Übungsblatt Varianz", null);
    if (found?.kind !== "ok") throw new Error("unreadable");
    // Its pages with the most words beside the title's first, then those with more of their own, then in order.
    expect(found.hits.map((hit) => [hit.document.id, hit.matched, hit.inTitle, hit.pages])).toEqual([
      ["3", 2, true, [2, 3]],
      ["1", 1, false, [1]],
    ]);
    const tied = await pack?.search("Kovarianz Varianz", null);
    expect(tied?.kind === "ok" && tied.hits.map((hit) => [hit.document.id, hit.matched, hit.pages])).toEqual([
      ["3", 2, [2, 3]],
      ["1", 1, [1]],
      ["2", 1, []],
    ]);
  });

  it("reads no file extension as a word of a title or folder path", async () => {
    const pack = await openTextPack(platform, TEST_KEY, TEST_LINK, stored((await packOf([
      ...SOURCES.slice(0, 2),
      { id: "4714", module: null, title: "Skript.PDF", path: "Allgemein/Skript.PDF", changed: null, pages: ["Ein Skript"] },
      { id: "4715", module: null, title: "Klausur 26.07.2024", path: "Allgemein/Klausur 26.07.2024", changed: null, pages: ["Termine"] },
    ])).bytes));
    const found = await pack?.search("pdf", null);
    expect(found?.kind === "ok" && [found.hits, found.unmatched.map((plan) => plan.term)]).toEqual([[], ["pdf"]]);
    // The title's own words still match, and a date at the end of a name is no extension.
    const named = await pack?.search("Skript 2024", null);
    expect(named?.kind === "ok" && named.hits.map((hit) => [hit.document.id, hit.inTitle])).toEqual([
      ["4714", true],
      ["4715", true],
    ]);
  });

  it("is an empty pack without any text, which opens and finds nothing", async () => {
    const built = await packOf([SOURCES[2] as TextSource]);
    expect(built).toMatchObject({ documents: 0, left: 0 });
    const pack = await openTextPack(platform, TEST_KEY, TEST_LINK, stored(built.bytes));
    expect(pack?.directory.documents).toEqual([]);
    expect(await pack?.search("lagrange", null)).toMatchObject({ kind: "ok", hits: [] });
  });

  it("reads pages from where it is asked, and says where to go on", async () => {
    const pack = await openTextPack(platform, TEST_KEY, TEST_LINK, stored((await packOf(SOURCES)).bytes));
    const document = pack?.directory.documents[0];
    if (!pack || !document) throw new Error("not opened");
    expect(await pack.pages(document, 2, 1_000)).toMatchObject({ kind: "ok", pages: [{ page: 2 }, { page: 3 }, { page: 4, text: "" }], next: null });
    expect(await pack.pages(document, 1, 10)).toMatchObject({ kind: "ok", pages: [{ page: 1 }], next: 2 });
  });

  it("splits a long document into parts and reads across them", { timeout: 60_000 }, async () => {
    const long: TextSource = { ...(SOURCES[0] as TextSource), pages: Array.from({ length: 120 }, (_, page) => words(page, 400)) };
    const built = await packOf([long]);
    const pack = await openTextPack(platform, TEST_KEY, TEST_LINK, stored(built.bytes));
    const document = pack?.directory.documents[0];
    if (!pack || !document) throw new Error("not opened");
    expect(document.parts.length).toBeGreaterThan(2);
    expect(document.parts.every((part) => part.length <= MAX_SEALED_PART_BYTES)).toBe(true);
    expect(pack.directory.shards.every((shard) => shard.length <= MAX_SEALED_SHARD_BYTES)).toBe(true);
    const across = await pack.pages(document, (document.parts[0]?.to ?? 0) - 1, 1_000_000);
    expect(across.kind === "ok" && across.pages.length).toBeGreaterThan(2);
    const found = await pack.search(words(77, 1), null);
    expect(found.kind === "ok" && found.hits[0]?.pages).toContain(78);
  });

  it("stays within its cap by leaving out the oldest documents", async () => {
    const many: TextSource[] = Array.from({ length: 40 }, (_, index) => ({
      id: `${1000 + index}`,
      module: null,
      title: `Dokument ${index}`,
      path: `D${index}.pdf`,
      changed: null,
      pages: Array.from({ length: 20 }, (_, page) => words(index * 100 + page, 300)),
    }));
    const built = await packOf(many, 400_000);
    expect(built.bytes.length).toBeLessThanOrEqual(400_000);
    expect(built.left).toBeGreaterThan(0);
    const pack = await openTextPack(platform, TEST_KEY, TEST_LINK, stored(built.bytes));
    expect(pack?.directory.documents.map((document) => document.id)).toEqual(many.slice(0, built.documents).map((source) => source.id));
    expect(pack?.directory.left).toBe(built.left);
    // Several rounds of building the index: seconds when the machine is busy.
  }, 60_000);

  it("opens under its own link and key only, and a pack replaced between reads is unreadable", async () => {
    const { bytes } = await packOf(SOURCES);
    expect(await openTextPack(platform, TEST_KEY, "another-link", stored(bytes))).toBeNull();
    expect(await openTextPack(platform, new Uint8Array(32).fill(9), TEST_LINK, stored(bytes))).toBeNull();
    const pack = await openTextPack(platform, TEST_KEY, TEST_LINK, stored(bytes, true));
    expect(await pack?.search("lagrange", null)).toEqual({ kind: "unreadable" });
  });

  it("refuses a piece moved to another place, pack or link", async () => {
    const packId = new Uint8Array(PACK_ID_BYTES).fill(1);
    const piece = await sealPiece(platform, TEST_KEY, TEST_LINK, packId, "part:0", ["Seite"]);
    expect(await openPiece(platform, TEST_KEY, TEST_LINK, packId, "part:0", piece)).toEqual({ kind: "ok", value: ["Seite"] });
    expect(await openPiece(platform, TEST_KEY, TEST_LINK, packId, "part:1", piece)).toEqual({ kind: "undecryptable" });
    expect(await openPiece(platform, TEST_KEY, TEST_LINK, packId, "shard:0", piece)).toEqual({ kind: "undecryptable" });
    expect(await openPiece(platform, TEST_KEY, TEST_LINK, new Uint8Array(PACK_ID_BYTES).fill(2), "part:0", piece)).toEqual({ kind: "undecryptable" });
    expect(await openPiece(platform, TEST_KEY, "another-link", packId, "part:0", piece)).toEqual({ kind: "undecryptable" });
    const pack = await openTextPack(platform, TEST_KEY, TEST_LINK, stored((await packOf(SOURCES)).bytes));
    const document = pack?.directory.documents[0];
    if (!pack || !document) throw new Error("not opened");
    // Only the directory's own documents: a copy with other places is none of them.
    expect(await pack.pages({ ...document }, 1, 1_000)).toEqual({ kind: "unreadable" });
  });

  it("refuses a directory whose places lie outside the pack, and a piece that inflates past its cap", async () => {
    const directory = { v: 1, built: 1, documents: [{ id: "1", module: null, title: "", path: "", changed: null, pages: 1, parts: [[1, 1, 0, 100]] }], shards: [], common: [], left: 0 };
    expect(readDirectory(directory, 99)).toBeNull();
    expect(readDirectory(directory, 100)).not.toBeNull();
    const packId = new Uint8Array(PACK_ID_BYTES);
    const bomb = await sealPiece(platform, TEST_KEY, TEST_LINK, packId, "part:0", "a".repeat(600_000));
    expect(bomb.length).toBeLessThan(2_000);
    expect(await openPiece(platform, TEST_KEY, TEST_LINK, packId, "part:0", bomb)).toEqual({ kind: "too-large" });
    expect(TEXT_HEADER_BYTES).toBe(21);
  });
});
