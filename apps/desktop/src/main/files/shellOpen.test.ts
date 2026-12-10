import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { openDocument, revealDocuments } from "./shellOpen";

let documents: string;
let started: string[];
let shown: string[];
/** Files carrying the Mark-of-the-Web; on a real disk `internetMark.ts` reads the stream. */
let marked: Set<string>;
const opener = {
  shell: {
    openPath: async (path: string) => {
      started.push(path);
      return "";
    },
    showItemInFolder: (path: string) => void shown.push(path),
  },
  isFromInternet: async (path: string) => marked.has(path),
};

beforeEach(() => {
  documents = join(mkdtempSync(join(tmpdir(), "sa-desktop-open-")), "Studium Autopilot");
  mkdirSync(documents, { recursive: true });
  started = [];
  shown = [];
  marked = new Set();
});
afterEach(() => rmSync(join(documents, ".."), { recursive: true, force: true }));

async function open(name: string, fromInternet = true): Promise<"started" | "shown"> {
  writeFileSync(join(documents, name), "x");
  if (fromInternet) marked.add(join(documents, name));
  else marked.delete(join(documents, name));
  started.length = 0;
  shown.length = 0;
  expect(await openDocument([documents], opener, pathToFileURL(join(documents, name)).href)).toBe("opened");
  expect(started.length + shown.length, name).toBe(1);
  return started.length ? "started" : "shown";
}

// Types Windows runs, or hands to a program that runs what is inside, that a denylist once let through.
const RUNS = [
  "exe", "cmd", "bat", "ps1", "js", "vbs", "lnk", "url", "msi", "hta",
  "py", "pyw", "chm", "msc", "iso", "vhd", "vhdx", "img", "appinstaller", "msix", "appx", "library-ms", "search-ms", "scf", "inf",
  "ps1xml", "wsc", "diagcab", "xll", "website", "theme", "mht", "docm", "xlsm", "sh", "msh", "jnlp",
  // PowerPoint starts a slide show straight into the show.
  "ppsx",
];

describe("opening a document from the student's folder", () => {
  it("never starts anything a file name can make Windows run: every other type is only shown in Explorer", async () => {
    for (const extension of RUNS) expect(await open(`Blatt 1.${extension}`), extension).toBe("shown");
    for (const name of ["Blatt 1.pdf.exe", "Blatt 1.PS1", "README", ".pdf", "Blatt 1.doc", "Blatt 1.svg", "Blatt 1.html", "Blatt 1.md"]) {
      expect(await open(name), name).toBe("shown");
    }
  });

  it("opens documents with Windows' program for them", async () => {
    for (const extension of ["pdf", "PDF", "docx", "xlsx", "pptx", "png", "jpg", "txt", "zip"]) {
      expect(await open(`Folien.${extension}`), extension).toBe("started");
    }
  });

  it("opens Office files only with the Mark-of-the-Web, which gets them Protected View; without it they are shown in Explorer", async () => {
    // A zip too: Explorer passes its mark on to what is unpacked from it. One name each: Windows' names ignore case.
    for (const [i, extension] of ["docx", "xlsx", "pptx", "DOCX", "csv", "zip"].entries()) {
      expect(await open(`Folien ${i}.${extension}`, false), extension).toBe("shown");
      expect(await open(`Folien ${i}.${extension}`, true), extension).toBe("started");
    }
    // Types Office has no part in open without it.
    for (const extension of ["pdf", "txt", "png"]) expect(await open(`Folien.${extension}`, false), extension).toBe("started");
  });

  it("follows no junction in either folder to a file elsewhere on the disk, though its path looks inside", async () => {
    const base = join(documents, "..");
    const attachments = join(base, "userData", "tmp", "postfach");
    const outside = join(base, "outside");
    for (const folder of [attachments, outside]) mkdirSync(folder, { recursive: true });
    writeFileSync(join(outside, "Folien.pdf"), "%PDF");
    marked.add(join(outside, "Folien.pdf"));
    for (const folder of [documents, attachments]) {
      // A junction needs no rights on Windows; elsewhere the type is ignored and this is a directory link.
      symlinkSync(outside, join(folder, "Abkürzung"), "junction");
      const uri = pathToFileURL(join(folder, "Abkürzung", "Folien.pdf")).href;
      await expect(openDocument([documents, attachments], opener, uri), folder).rejects.toThrow("path refused");
      await expect(revealDocuments([documents, attachments], opener.shell, [uri]), folder).rejects.toThrow("path refused");
    }
    expect([...started, ...shown]).toEqual([]);
  });

  it("refuses a name whose type Windows reads otherwise: a stream after a colon, a device name, a trailing dot or space", async () => {
    writeFileSync(join(documents, "Folien.pdf"), "%PDF");
    const base = pathToFileURL(documents).href;
    for (const name of ["Folien.pdf:evil.exe", "Folien.pdf:Zone.Identifier", "NUL.pdf", "con", "Folien.exe.", "Folien.exe%20", "a%01b.pdf"]) {
      await expect(openDocument([documents], opener, `${base}/${name}`), name).rejects.toThrow("path refused");
      await expect(revealDocuments([documents], opener.shell, [`${base}/${name}`]), name).rejects.toThrow("path refused");
    }
    expect([...started, ...shown]).toEqual([]);
  });

  it("takes a name starting with two dots as a name inside the folder, and a share's URI only for a folder on that share", async () => {
    writeFileSync(join(documents, "..Notizen.pdf"), "%PDF");
    expect(await openDocument([documents], opener, pathToFileURL(join(documents, "..Notizen.pdf")).href)).toBe("opened");
    expect(started).toEqual([join(documents, "..Notizen.pdf")]);
    for (const uri of ["file://server/share/Studium%20Autopilot/Folien.pdf", "file:Folien.pdf", "http://x/Folien.pdf"]) {
      await expect(openDocument([documents], opener, uri), uri).rejects.toThrow("path refused");
    }
  });
});
