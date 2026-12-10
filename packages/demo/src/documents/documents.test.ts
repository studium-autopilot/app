import { describe, expect, it } from "vitest";
import { demoDay } from "../dates";
import { iliasWorld } from "../ilias/world";
import { MONDAY } from "../testing";
import { crc32 } from "./bytes";
import type { DemoFile } from "./files";
import { pdfDocument } from "./pdf";
import { zipArchive } from "./zip";

const text = (bytes: Uint8Array) => String.fromCharCode(...bytes);
const streams = (bytes: Uint8Array) => [...text(bytes).matchAll(/stream\n([\s\S]*?)\nendstream/g)].map((m) => m[1] ?? "");

function fileOf(ref: number, revision: 1 | 2): DemoFile {
  const found = iliasWorld(demoDay(MONDAY), revision).find(ref);
  if (found?.kind !== "node" || found.node.kind !== "file") throw new Error(`no file ${ref}`);
  return found.node.file;
}

describe("pdfDocument", () => {
  const pdf = pdfDocument([{ heading: "Kapitel 3 – Gleichgewicht", lines: ["Größe (p, x)", "Preis € \\ Menge"] }, { heading: "Zwei", lines: [] }],
    { landscape: true, header: "B180 Übung" });

  it("writes a cross-reference table whose offsets point at the objects", () => {
    const file = text(pdf);
    const xref = Number(/startxref\n(\d+)/.exec(file)?.[1]);
    expect(file.slice(xref, xref + 4)).toBe("xref");
    const offsets = [...file.slice(xref).matchAll(/^(\d{10}) 00000 n $/gm)].map((m) => Number(m[1]));
    offsets.forEach((offset, index) => expect(file.slice(offset).startsWith(`${index + 1} 0 obj`)).toBe(true));
    expect(file).toContain("/Count 2");
    for (const match of file.matchAll(/<< \/Length (\d+) >>\nstream\n/g)) {
      const start = (match.index ?? 0) + match[0].length;
      expect(file.slice(start + Number(match[1]), start + Number(match[1]) + 10)).toBe("\nendstream");
    }
  });

  it("encodes German text in WinAnsi and escapes string delimiters", () => {
    const [first] = streams(pdf);
    expect(first).toContain("(Kapitel 3 \u0096 Gleichgewicht) Tj");
    expect(first).toContain("(Größe \\(p, x\\)) Tj");
    expect(first).toContain("(Preis \u0080 \\\\ Menge) Tj");
  });

  it("gives the same bytes every time", () => {
    expect(fileOf(5310112, 2).bytes()).toEqual(fileOf(5310112, 2).bytes());
  });
});

describe("demo documents", () => {
  it("has a second version of the B180 slides that changes pages 2 and 3 only", () => {
    const [before, after] = [streams(fileOf(5310213, 1).bytes()), streams(fileOf(5310213, 2).bytes())];
    expect(before).toHaveLength(4);
    expect(before.map((page, index) => page !== after[index])).toEqual([false, true, true, false]);
  });

  it("renders every demo file (the PDF writer refuses characters its font lacks)", () => {
    const world = iliasWorld(demoDay(MONDAY), 2);
    let count = 0;
    for (let ref = 5310100; ref < 5310800; ref++) {
      const found = world.find(ref);
      if (found?.kind !== "node" || found.node.kind !== "file") continue;
      expect(() => found.node.kind === "file" && found.node.file.bytes(), found.node.title).not.toThrow();
      count++;
    }
    expect(count).toBeGreaterThan(30);
    expect(() => pdfDocument([{ heading: "√2", lines: [] }], { landscape: false, header: "" })).toThrow(/U\+221A/);
  });

  it("builds valid ZIP archives for the .zip files", () => {
    const zip = zipArchive([{ name: "a.txt", text: "Hallo" }]);
    const view = new DataView(zip.buffer);
    expect(view.getUint32(0, true)).toBe(0x04034b50);
    expect(view.getUint32(14, true)).toBe(crc32(new Uint8Array([72, 97, 108, 108, 111])));
    expect(view.getUint32(zip.length - 22, true)).toBe(0x06054b50);
    expect(crc32(new Uint8Array([72, 101, 108, 108, 111]))).toBe(0xf7d18982); // "Hello"
    expect(fileOf(5310521, 2).extension).toBe("zip");
  });
});
