import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { isFromInternet, markFromInternet } from "./internetMark";

let folder: string;
beforeEach(() => void (folder = mkdtempSync(join(tmpdir(), "sa-desktop-mark-"))));
afterEach(() => rmSync(folder, { recursive: true, force: true }));

describe.skipIf(process.platform !== "win32")("the Mark-of-the-Web on Windows", () => {
  it("writes only ZoneId=3 without any URL or session, and treats zones >= 3 as Internet", async () => {
    const file = join(folder, "Folien.docx");
    writeFileSync(file, "x");
    expect(await isFromInternet(file)).toBe(false);
    expect(await markFromInternet(file)).toBe(true);
    expect(readFileSync(`${file}:Zone.Identifier`, "utf8")).toBe("[ZoneTransfer]\r\nZoneId=3\r\n");
    expect(await isFromInternet(file)).toBe(true);
    expect(readdirSync(folder)).toEqual(["Folien.docx"]);
    writeFileSync(`${file}:Zone.Identifier`, "[ZoneTransfer]\r\nZoneId=2\r\n");
    expect(await isFromInternet(file)).toBe(false);
  });
});

describe.skipIf(process.platform === "win32")("elsewhere", () => {
  it("writes nothing so a colon never creates a second file", async () => {
    const file = join(folder, "Folien.docx");
    writeFileSync(file, "x");
    expect(await markFromInternet(file)).toBe(false);
    expect(readdirSync(folder)).toEqual(["Folien.docx"]);
  });
});
