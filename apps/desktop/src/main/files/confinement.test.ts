import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { rename } from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename, join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { confine } from "./confine";
import { DISK_IO, MAX_WRITERS, createMainFiles, type MoveIo } from "./documents";
import { isStagingName } from "./staging";

let base: string;
let documents: string;
let tmp: string;
let attachments: string;

beforeEach(() => {
  base = mkdtempSync(join(tmpdir(), "sa-desktop-confine-"));
  documents = join(base, "Documents", "Studium Autopilot");
  tmp = join(base, "userData", "tmp");
  attachments = join(base, "Temp", "postfach");
  for (const folder of [documents, tmp, attachments]) mkdirSync(folder, { recursive: true });
});
afterEach(() => rmSync(base, { recursive: true, force: true }));

const roots = () => ({ documents, tmp, attachments });

describe("what leaves or replaces a root of the app's folders", () => {
  it("nothing moves out of the student's folder, so a folder never reaches tmp/ to be deleted whole or come back unmarked", async () => {
    const files = createMainFiles(roots());
    mkdirSync(join(documents, "S100 Mathe"));
    writeFileSync(join(documents, "S100 Mathe", "Folien.pdf"), "%PDF");
    for (const target of ["tmp/x", "tmp/document-sync/S100 Mathe", "tmp/postfach/x/Folien.pdf"]) {
      await expect(files.move("Documents/S100 Mathe", target), target).rejects.toThrow("path refused");
      await expect(files.move("Documents/S100 Mathe/Folien.pdf", target), target).rejects.toThrow("path refused");
    }
    expect(readdirSync(join(documents, "S100 Mathe"))).toEqual(["Folien.pdf"]);
    // Within the folder (a module renamed) a folder still moves.
    await files.move("Documents/S100 Mathe", "Documents/S100 Mathematik");
    expect(existsSync(join(documents, "S100 Mathematik", "Folien.pdf"))).toBe(true);
  });

  it("only a file comes into the student's folder from outside it: a folder's files would arrive without the mark", async () => {
    const marked: string[] = [];
    const io: MoveIo = { ...DISK_IO, markFromInternet: async (full) => (marked.push(full), true) };
    const files = createMainFiles(roots(), io);
    await files.writeBytes("tmp/eigene/x/Makro.docm", new Uint8Array([1]));
    await expect(files.move("tmp/eigene/x", "Documents/S100 Mathe")).rejects.toThrow("path refused");
    await expect(files.move("tmp/eigene", "tmp/other")).rejects.toThrow("path refused");
    expect(existsSync(join(documents, "S100 Mathe"))).toBe(false);
    await files.move("tmp/eigene/x/Makro.docm", "Documents/Makro.docm");
    expect(marked).toEqual([join(tmp, "eigene", "x", "Makro.docm")]);
  });

  it("refuses to move, write, empty or delete a root folder itself", async () => {
    const files = createMainFiles(roots());
    await files.writeBytes("tmp/a.part", new Uint8Array([1]));
    for (const root of ["Documents", "Device", "tmp", "tmp/postfach"]) {
      await expect(files.move("tmp/a.part", root), root).rejects.toThrow("path refused");
      await expect(files.move(root, "Documents/x"), root).rejects.toThrow("path refused");
      await expect(files.remove(root), root).rejects.toThrow("path refused");
      await expect(files.removeEmptyDirectory(root), root).rejects.toThrow("path refused");
      await expect(files.writeBytes(root, new Uint8Array([1])), root).rejects.toThrow("path refused");
      await expect(files.openWriter(root), root).rejects.toThrow("path refused");
    }
    rmSync(join(tmp, "a.part"));
    await expect(files.removeEmptyDirectory("tmp")).rejects.toThrow("path refused");
    await expect(files.removeTree("tmp")).rejects.toThrow("path refused");
    expect(statSync(tmp).isDirectory()).toBe(true);
    // The sign-out's clearing of the attachments empties their folder and leaves the folder.
    await files.writeBytes("tmp/postfach/a1/Merkblatt.pdf", new Uint8Array([1]));
    await files.removeTree("tmp/postfach");
    expect(readdirSync(attachments)).toEqual([]);
  });

  it("names starting with two dots are names, not a way out", () => {
    expect(confine(roots(), "Documents/..Notizen.pdf")).toBe(join(documents, "..Notizen.pdf"));
    expect(confine(roots(), "tmp/..a.part")).toBe(join(tmp, "..a.part"));
    expect(() => confine(roots(), "Documents/..")).toThrow("path refused");
  });

  it("keeps at most MAX_WRITERS writers open", async () => {
    const files = createMainFiles(roots());
    const ids: number[] = [];
    for (let i = 0; i < MAX_WRITERS; i++) ids.push(await files.openWriter(`tmp/w/${i}.part`));
    await expect(files.openWriter("tmp/w/one-more.part")).rejects.toThrow("too many");
    await files.closeWriter(ids[0] ?? 0);
    await files.closeWriter(await files.openWriter("tmp/w/one-more.part"));
    for (const id of ids.slice(1)) await files.closeWriter(id);
  });
});

describe("an attachment written into its folder", () => {
  it("is there under its name only with the mark: written hidden under a staging name, marked, then renamed", async () => {
    const marked = new Set<string>();
    const events: string[] = [];
    const io: MoveIo = {
      async rename(from, to) {
        await rename(from, to);
        events.push(`rename ${isStagingName(basename(from))} ${basename(to)} marked=${marked.has(from)}`);
        if (marked.delete(from)) marked.add(to);
      },
      markFromInternet: async (full) => (marked.add(full), events.push(`mark ${isStagingName(basename(full))}`), true),
      isFromInternet: async (full) => marked.has(full),
      setHidden: async (full, on) => void events.push(`hidden ${on} ${isStagingName(basename(full))}`),
    };
    const files = createMainFiles(roots(), io);
    await files.writeBytes("tmp/postfach/k3x9/Tabelle.xlsx", new Uint8Array([80, 75]));
    expect(events).toEqual(["hidden true true", "mark true", "hidden false true", "rename true Tabelle.xlsx marked=true"]);
    expect(readdirSync(join(attachments, "k3x9"))).toEqual(["Tabelle.xlsx"]);
    expect(marked.has(join(attachments, "k3x9", "Tabelle.xlsx"))).toBe(true);
  });

  it("leaves no staging file behind when the write fails", async () => {
    const io: MoveIo = { ...DISK_IO, markFromInternet: async () => Promise.reject(new Error("refused")) };
    const files = createMainFiles(roots(), io);
    await expect(files.writeBytes("tmp/postfach/k3x9/Tabelle.xlsx", new Uint8Array([1]))).rejects.toThrow("refused");
    expect(readdirSync(join(attachments, "k3x9"))).toEqual([]);
  });
});
