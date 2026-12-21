import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { openDocument, revealDocuments } from "./shellOpen";

let documents: string;
let started: string[];
let shown: string[];
let marked: Set<string>;
const opener = {
  shell: {
    openPath: async (path: string) => (started.push(path), ""),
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
  return started.length ? "started" : "shown";
}

describe("shellOpen allowlist and confinement", () => {
  it("only opens allowlisted document types; executables/scripts are shown in Explorer and Office/zip require Mark-of-the-Web", async () => {
    for (const name of ["a.exe", "a.ps1", "a.lnk", "a.docm", "a.html", "a.pdf.exe", "a.ppsx"]) {
      expect(await open(name), name).toBe("shown");
    }
    expect(await open("Folien.pdf", false)).toBe("started");
    for (const ext of ["docx", "xlsx", "pptx", "zip"]) {
      expect(await open(`f.${ext}`, false), ext).toBe("shown");
      expect(await open(`f.${ext}`, true), ext).toBe("started");
    }
  });

  it("refuses junctions outside the folder, ADS/device names, trailing dots/spaces, and non-local URIs", async () => {
    const outside = join(documents, "..", "outside");
    mkdirSync(outside, { recursive: true });
    writeFileSync(join(outside, "Folien.pdf"), "%PDF");
    symlinkSync(outside, join(documents, "Link"), "junction");
    const linked = pathToFileURL(join(documents, "Link", "Folien.pdf")).href;
    await expect(openDocument([documents], opener, linked)).rejects.toThrow("path refused");
    await expect(revealDocuments([documents], opener.shell, [linked])).rejects.toThrow("path refused");

    const base = pathToFileURL(documents).href;
    for (const bad of [
      `${base}/Folien.pdf:evil.exe`,
      `${base}/con`,
      `${base}/Folien.exe.`,
      `${base}/Folien.exe%20`,
      "file://server/share/x.pdf",
      "http://x/Folien.pdf",
    ]) {
      await expect(openDocument([documents], opener, bad), bad).rejects.toThrow("path refused");
    }
    expect([...started, ...shown]).toEqual([]);
  });
});
