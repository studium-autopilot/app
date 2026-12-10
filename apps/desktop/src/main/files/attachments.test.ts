import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { DISK_IO, createMainFiles, type MoveIo } from "./documents";
import { isFromInternet } from "./internetMark";
import { openDocument, revealDocuments } from "./shellOpen";

let base: string;
let documents: string;
let tmp: string;
let attachments: string;
let marked: Set<string>;
let started: string[];
let shown: string[];

/** A volume that keeps the mark, on any system: records what was marked, and the mark goes with a rename as on NTFS. */
const recording: MoveIo = {
  ...DISK_IO,
  async rename(from, to) {
    await DISK_IO.rename(from, to);
    if (marked.delete(from)) marked.add(to);
  },
  async markFromInternet(full) {
    marked.add(full);
    return true;
  },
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
  // Outside the app data, as `profile.ts` puts it: a Store package's app data is redirected into the package.
  attachments = join(base, "Temp", "Studium Autopilot", "postfach");
  for (const folder of [documents, tmp, attachments, join(base, "outside")]) mkdirSync(folder, { recursive: true });
  marked = new Set();
  started = [];
  shown = [];
});
afterEach(() => rmSync(base, { recursive: true, force: true }));

describe("mail attachments", () => {
  it("are written into the app's attachment folder with the Mark-of-the-Web, never into the student's folder", async () => {
    const files = createMainFiles({ documents, tmp, attachments }, recording);
    await files.writeBytes("tmp/postfach/k3x9/Merkblatt.pdf", new Uint8Array([37, 80, 68, 70]));
    expect([...marked]).toEqual([join(attachments, "k3x9", "Merkblatt.pdf")]);
    // Downloads in flight are marked when they move into the student's folder, not here.
    await files.writeBytes("tmp/document-sync/a.part", new Uint8Array([1]));
    expect(marked.size).toBe(1);
    await expect(files.writeBytes("Documents/Merkblatt.pdf", new Uint8Array([1]))).rejects.toThrow();
    for (const escape of ["tmp/postfach/../../../outside/x.pdf", "tmp/postfach/k3x9/..\\..\\x.pdf", "tmp/postfach/a:Zone.Identifier"]) {
      await expect(files.writeBytes(escape, new Uint8Array([1])), escape).rejects.toThrow();
    }
  });

  it("land in their own folder outside the app data, where Explorer and programs outside a Store package find them", async () => {
    const files = createMainFiles({ documents, tmp, attachments }, recording);
    await files.writeBytes("tmp/postfach/k3x9/Merkblatt.pdf", new Uint8Array([37, 80, 68, 70]));
    expect(existsSync(join(attachments, "k3x9", "Merkblatt.pdf"))).toBe(true);
    expect(existsSync(join(tmp, "postfach"))).toBe(false);
    // The app data's old place opens nothing.
    mkdirSync(join(tmp, "postfach", "k3x9"), { recursive: true });
    writeFileSync(join(tmp, "postfach", "k3x9", "Merkblatt.pdf"), "%PDF");
    await expect(openDocument([documents, attachments], opener, uri(join(tmp, "postfach", "k3x9", "Merkblatt.pdf")))).rejects.toThrow("path refused");
    expect(await openDocument([documents, attachments], opener, uri(join(attachments, "k3x9", "Merkblatt.pdf")))).toBe("opened");
    expect(started).toEqual([join(attachments, "k3x9", "Merkblatt.pdf")]);
  });

  it("are written again after Windows' temporary folder or the sign-out emptied their folder", async () => {
    const files = createMainFiles({ documents, tmp, attachments }, recording);
    rmSync(join(attachments, ".."), { recursive: true, force: true });
    await files.writeBytes("tmp/postfach/a1/Merkblatt.pdf", new Uint8Array([1]));
    expect(existsSync(join(attachments, "a1", "Merkblatt.pdf"))).toBe(true);
    await files.removeTree("tmp/postfach");
    expect(await files.exists("tmp/postfach/a1/Merkblatt.pdf")).toBe(false);
    await files.writeBytes("tmp/postfach/a2/Merkblatt.pdf", new Uint8Array([1]));
    expect(existsSync(join(attachments, "a2", "Merkblatt.pdf"))).toBe(true);
  });

  it("get there only by being written with the mark: no writer and no move puts a file into the attachment folder", async () => {
    const files = createMainFiles({ documents, tmp, attachments }, recording);
    await expect(files.openWriter("tmp/postfach/x/report.pdf")).rejects.toThrow("path refused");
    await files.writeBytes("tmp/document-sync/a.part", new Uint8Array([1]));
    await files.writeBytes("tmp/postfach/k3x9/Merkblatt.pdf", new Uint8Array([1]));
    for (const target of ["tmp/postfach/x/report.pdf", "tmp/postfach/k3x9/Merkblatt.pdf", "tmp/postfach"]) {
      await expect(files.move("tmp/document-sync/a.part", target), target).rejects.toThrow("path refused");
    }
    expect(existsSync(join(attachments, "x"))).toBe(false);
    // Elsewhere in the temporary folder both still work, as the document sync needs them.
    const writer = await files.openWriter("tmp/document-sync/b.part");
    await files.closeWriter(writer);
    await files.move("tmp/document-sync/b.part", "tmp/document-sync/c.part");
    expect(existsSync(join(tmp, "document-sync", "c.part"))).toBe(true);
  });

  it.skipIf(process.platform !== "win32")("treat the attachment folder under another spelling (Windows ignores case) as that folder", async () => {
    const files = createMainFiles({ documents, tmp, attachments }, recording);
    await files.writeBytes("tmp/Postfach/k3x9/Merkblatt.pdf", new Uint8Array([1]));
    expect(marked.size).toBe(1);
    await expect(files.openWriter("tmp/POSTFACH/x/report.pdf")).rejects.toThrow("path refused");
  });

  it("open only through the allowlist: a document type with Windows' program, anything that runs shown in Explorer", async () => {
    const files = createMainFiles({ documents, tmp, attachments }, recording);
    for (const name of ["Merkblatt.pdf", "Tabelle.xlsx", "rechnung.pdf.exe", "Makro.docm", "Info.html"]) {
      await files.writeBytes(`tmp/postfach/r1/${name}`, new Uint8Array([1]));
      expect(await openDocument([documents, attachments], opener, uri(join(attachments, "r1", name)))).toBe("opened");
    }
    expect(started).toEqual([join(attachments, "r1", "Merkblatt.pdf"), join(attachments, "r1", "Tabelle.xlsx")]);
    expect(shown).toEqual(["rechnung.pdf.exe", "Makro.docm", "Info.html"].map((name) => join(attachments, "r1", name)));
  });

  it("open and show nothing outside the attachment folder and the student's folder, also elsewhere in the app's data", async () => {
    writeFileSync(join(tmp, "a.part"), "x");
    writeFileSync(join(base, "outside", "secret.txt"), "x");
    mkdirSync(join(tmp, "postfachx"), { recursive: true });
    writeFileSync(join(tmp, "postfachx", "x.pdf"), "x");
    const refused = [join(tmp, "a.part"), join(base, "outside", "secret.txt"), join(tmp, "postfachx", "x.pdf"), attachments];
    for (const full of refused) {
      await expect(openDocument([documents, attachments], opener, uri(full)), full).rejects.toThrow("path refused");
      await expect(revealDocuments([documents, attachments], shell, [uri(full)]), full).rejects.toThrow("path refused");
    }
    expect([...started, ...shown]).toEqual([]);
  });
});

describe.skipIf(process.platform !== "win32")("mail attachments on Windows' own disk", () => {
  it("carry Zone.Identifier with ZoneId=3, so Office opens them in Protected View", async () => {
    const files = createMainFiles({ documents, tmp, attachments });
    await files.writeBytes("tmp/postfach/r2/Tabelle.xlsx", new Uint8Array([80, 75, 3, 4]));
    const full = join(attachments, "r2", "Tabelle.xlsx");
    expect(readFileSync(`${full}:Zone.Identifier`, "utf8")).toBe("[ZoneTransfer]\r\nZoneId=3\r\n");
    expect(await isFromInternet(full)).toBe(true);
  });
});
