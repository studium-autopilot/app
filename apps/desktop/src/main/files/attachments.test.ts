import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { DISK_IO, createMainFiles, type MoveIo } from "./documents";
import { openDocument } from "./shellOpen";

let base: string;
let documents: string;
let tmp: string;
let attachments: string;
let marked: Set<string>;
let started: string[];
let shown: string[];

const recording: MoveIo = {
  ...DISK_IO,
  async rename(from, to) {
    await DISK_IO.rename(from, to);
    if (marked.delete(from)) marked.add(to);
  },
  markFromInternet: async (full) => (marked.add(full), true),
};
const shell = {
  openPath: async (path: string) => (started.push(path), ""),
  showItemInFolder: (path: string) => void shown.push(path),
};
const opener = { shell, isFromInternet: async (full: string) => marked.has(full) };
const uri = (full: string) => pathToFileURL(full).href;

beforeEach(() => {
  base = mkdtempSync(join(tmpdir(), "sa-desktop-attachments-"));
  documents = join(base, "Documents", "Studium Autopilot");
  tmp = join(base, "userData", "tmp");
  attachments = join(base, "Temp", "Studium Autopilot", "postfach");
  for (const folder of [documents, tmp, attachments, join(base, "outside")]) mkdirSync(folder, { recursive: true });
  marked = new Set();
  started = [];
  shown = [];
});
afterEach(() => rmSync(base, { recursive: true, force: true }));

describe("mail attachments and downloaded document marking", () => {
  it("writes attachments only into the attachment folder with Mark-of-the-Web, never via openWriter/move, and enforces allowlist on open", async () => {
    const files = createMainFiles({ documents, tmp, attachments }, recording);
    await files.writeBytes("tmp/postfach/k3x9/Merkblatt.pdf", new Uint8Array([37, 80, 68, 70]));
    await files.writeBytes("tmp/postfach/k3x9/rechnung.pdf.exe", new Uint8Array([1]));
    expect(marked.has(join(attachments, "k3x9", "Merkblatt.pdf"))).toBe(true);
    expect(existsSync(join(tmp, "postfach"))).toBe(false);

    await expect(files.openWriter("tmp/postfach/x/report.pdf")).rejects.toThrow("path refused");
    await files.writeBytes("tmp/document-sync/a.part", new Uint8Array([1]));
    await expect(files.move("tmp/document-sync/a.part", "tmp/postfach/x/report.pdf")).rejects.toThrow("path refused");
    await files.move("tmp/document-sync/a.part", "Documents/S100/Folien.pdf");
    expect(marked.has(join(documents, "S100", "Folien.pdf"))).toBe(true);

    expect(await openDocument([documents, attachments], opener, uri(join(attachments, "k3x9", "Merkblatt.pdf")))).toBe(
      "opened",
    );
    expect(
      await openDocument([documents, attachments], opener, uri(join(attachments, "k3x9", "rechnung.pdf.exe"))),
    ).toBe("opened");
    expect(started).toEqual([join(attachments, "k3x9", "Merkblatt.pdf")]);
    expect(shown).toEqual([join(attachments, "k3x9", "rechnung.pdf.exe")]);

    writeFileSync(join(base, "outside", "secret.txt"), "x");
    await expect(
      openDocument([documents, attachments], opener, uri(join(base, "outside", "secret.txt"))),
    ).rejects.toThrow("path refused");
  });
});
