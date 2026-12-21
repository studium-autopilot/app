/** Text pack sealing, prefix/title search, paging, cap eviction, and tamper/inflate guards. */
import { describe, expect, it } from "vitest";
import { nodePlatform, TEST_KEY, TEST_LINK } from "../testing";
import { buildTextPack, type TextSource } from "./buildTextPack";
import { openTextPack, TEXT_HEAD_BYTES, type StoredText } from "./readTextPack";
import { openPiece, PACK_ID_BYTES, sealPiece } from "./textBlob";
import { readDirectory } from "./textDirectory";

const platform = nodePlatform();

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
    pages: ["Die Lagrangefunktion und ihre Bedingungen", "Ein Beispiel", "Übungsaufgabe zur Lagrange-Methode", ""],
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

const stored = (bytes: Uint8Array, changed = false): StoredText => ({
  size: bytes.length,
  uploaded: 1,
  head: bytes.slice(0, TEXT_HEAD_BYTES),
  read: async (at, length) => (changed ? null : bytes.slice(at, at + length)),
});

const packOf = async (sources: readonly TextSource[], maxBytes?: number) => {
  const built = await buildTextPack(platform, TEST_KEY, TEST_LINK, sources, {
    built: 1_000,
    ...(maxBytes ? { maxBytes } : {}),
  });
  if (!built) throw new Error("no pack");
  return built;
};

describe("text pack search, paging and eviction", () => {
  it("indexes folded prefixes, titles/folders (ignoring extensions), skips empty docs, and pages reads", async () => {
    const built = await packOf(SOURCES);
    expect(built).toMatchObject({ documents: 2, left: 0 });
    const pack = (await openTextPack(platform, TEST_KEY, TEST_LINK, stored(built.bytes)))!;
    const found = await pack.search("Lagrange Varianz", null);
    expect(found.kind === "ok" && found.hits.map((h) => [h.document.id, h.matched])).toEqual([
      ["4712", 2],
      ["4711", 1],
    ]);
    const folded = await pack.search("ubung", null);
    expect(folded.kind === "ok" && folded.hits.map((h) => [h.document.id, h.inTitle])).toEqual([
      ["4711", false],
      ["4712", true],
    ]);
    const ext = await pack.search("pdf", null);
    expect(ext.kind === "ok" && ext.hits).toEqual([]);
    expect(await pack.pages(pack.directory.documents[0]!, 1, 10)).toMatchObject({
      kind: "ok",
      pages: [{ page: 1 }],
      next: 2,
    });
  });

  it("evicts oldest documents to stay under maxBytes", async () => {
    const many: TextSource[] = Array.from({ length: 12 }, (_, i) => ({
      id: `${1000 + i}`,
      module: null,
      title: `Dokument ${i}`,
      path: `D${i}.pdf`,
      changed: null,
      pages: Array.from({ length: 10 }, (_, p) => words(i * 100 + p, 200)),
    }));
    const built = await packOf(many, 80_000);
    expect(built.bytes.length).toBeLessThanOrEqual(80_000);
    expect(built.left).toBeGreaterThan(0);
    const pack = await openTextPack(platform, TEST_KEY, TEST_LINK, stored(built.bytes));
    expect(pack?.directory.left).toBe(built.left);
  });
});

describe("text pack sealing and integrity", () => {
  it("binds pack and pieces to key, link, packId and slot, rejects out-of-bounds directory and inflate bombs", async () => {
    const { bytes } = await packOf(SOURCES);
    expect(await openTextPack(platform, TEST_KEY, "another-link", stored(bytes))).toBeNull();
    expect(await openTextPack(platform, new Uint8Array(32).fill(9), TEST_LINK, stored(bytes))).toBeNull();
    const replaced = await openTextPack(platform, TEST_KEY, TEST_LINK, stored(bytes, true));
    expect(await replaced?.search("lagrange", null)).toEqual({ kind: "unreadable" });

    const packId = new Uint8Array(PACK_ID_BYTES).fill(1);
    const piece = await sealPiece(platform, TEST_KEY, TEST_LINK, packId, "part:0", ["Seite"]);
    expect(await openPiece(platform, TEST_KEY, TEST_LINK, packId, "part:0", piece)).toEqual({
      kind: "ok",
      value: ["Seite"],
    });
    expect(await openPiece(platform, TEST_KEY, TEST_LINK, packId, "part:1", piece)).toEqual({ kind: "undecryptable" });
    expect(await openPiece(platform, TEST_KEY, "other", packId, "part:0", piece)).toEqual({ kind: "undecryptable" });

    const dir = {
      v: 1,
      built: 1,
      documents: [{ id: "1", module: null, title: "", path: "", changed: null, pages: 1, parts: [[1, 1, 0, 100]] }],
      shards: [],
      common: [],
      left: 0,
    };
    expect(readDirectory(dir, 99)).toBeNull();
    expect(readDirectory(dir, 100)).not.toBeNull();
    // A newer app may file a document under a code of a form this server's build doesn't know: it stays, damage doesn't.
    const newer = (module: string) => ({ ...dir, documents: [{ ...dir.documents[0], module }] });
    expect(readDirectory(newer("NEU-B 7.IIa"), 100)?.documents[0]?.module).toBe("NEU-B 7.IIa");
    expect(readDirectory(newer("NEU-B\n7"), 100)).toBeNull();
    const bomb = await sealPiece(platform, TEST_KEY, TEST_LINK, packId, "part:0", "a".repeat(600_000));
    expect(await openPiece(platform, TEST_KEY, TEST_LINK, packId, "part:0", bomb)).toEqual({ kind: "too-large" });
  });
});
