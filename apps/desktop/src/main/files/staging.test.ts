import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, symlinkSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { isStagingName, removeStaleStaging, stagingName } from "./staging";

let base: string;
let documents: string;

beforeEach(() => {
  base = mkdtempSync(join(tmpdir(), "sa-desktop-staging-"));
  documents = join(base, "Studium Autopilot");
  mkdirSync(join(documents, "S100 Mathe", "Übungen"), { recursive: true });
});
afterEach(() => rmSync(base, { recursive: true, force: true }));

const START = Date.UTC(2026, 11, 1, 9);
const put = (path: string, at: number) => {
  writeFileSync(path, "x");
  utimesSync(path, at / 1000, at / 1000);
};

describe("staging files of a copy across drives", () => {
  it("have a name of the app's own pattern", () => {
    expect(isStagingName(stagingName("S100 Folien.pdf"))).toBe(true);
    expect(stagingName("a.pdf")).not.toBe(stagingName("a.pdf"));
  });

  it("left by a crash are removed at the next start, in every subfolder; a student's file with a similar name stays", async () => {
    const stale = [
      join(documents, ".S100 Folien.pdf.0123456789ab.moving"),
      join(documents, "S100 Mathe", "Übungen", ".Blatt 1.pdf.a1b2c3d4e5f6.moving"),
    ];
    const students = [
      ".Folien.moving",
      "S100 Folien.pdf.0123456789ab.moving",
      ".S100 Folien.pdf.0123456789AB.moving",
      ".S100 Folien.pdf.0123456789ab.moving.txt",
      ".S100 Folien.pdf.0123456789a.moving",
      "Notizen.moving",
    ].map((name) => join(documents, "S100 Mathe", name));
    for (const file of [...stale, ...students]) put(file, START - 60_000);
    // A move of this run, already under way when the cleanup reaches it.
    const running = join(documents, "S100 Mathe", ".S100 Skript.pdf.ffffffffffff.moving");
    put(running, START + 1_000);

    expect(await removeStaleStaging(documents, START)).toBe(2);
    for (const file of stale) expect(existsSync(file), file).toBe(false);
    for (const file of [...students, running]) expect(existsSync(file), file).toBe(true);
  });

  it("never follow a junction out of the folder", async () => {
    const elsewhere = join(base, "Elsewhere");
    mkdirSync(elsewhere);
    const outside = join(elsewhere, ".a.pdf.0123456789ab.moving");
    put(outside, START - 60_000);
    symlinkSync(elsewhere, join(documents, "Link"), "junction");
    expect(await removeStaleStaging(documents, START)).toBe(0);
    expect(readdirSync(elsewhere)).toEqual([".a.pdf.0123456789ab.moving"]);
  });

  it("leave a folder that isn't there alone", async () => {
    expect(await removeStaleStaging(join(base, "missing"), START)).toBe(0);
  });
});
