import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { isFromInternet, markFromInternet } from "./internetMark";

let folder: string;
beforeEach(() => void (folder = mkdtempSync(join(tmpdir(), "sa-desktop-mark-"))));
afterEach(() => rmSync(folder, { recursive: true, force: true }));

describe.skipIf(process.platform !== "win32")("the Mark-of-the-Web on Windows' disk", () => {
  it("is the Internet zone and nothing more: no address that could name a course or carry a session", async () => {
    const file = join(folder, "Folien.docx");
    writeFileSync(file, "x");
    expect(await isFromInternet(file)).toBe(false);
    expect(await markFromInternet(file)).toBe(true);
    expect(readFileSync(`${file}:Zone.Identifier`, "utf8")).toBe("[ZoneTransfer]\r\nZoneId=3\r\n");
    expect(await isFromInternet(file)).toBe(true);
    // A stream, not a second file.
    expect(readdirSync(folder)).toEqual(["Folien.docx"]);
  });

  it("counts the Internet zone and stricter, not the intranet or the computer's own", async () => {
    const file = join(folder, "Folien.docx");
    writeFileSync(file, "x");
    for (const [zone, counts] of [[0, false], [1, false], [2, false], [3, true], [4, true]] as const) {
      writeFileSync(`${file}:Zone.Identifier`, `[ZoneTransfer]\r\nZoneId=${zone}\r\nHostUrl=about:internet\r\n`);
      expect(await isFromInternet(file), String(zone)).toBe(counts);
    }
  });

  it("answers false where no stream can be written, and never throws", async () => {
    expect(await markFromInternet(join(folder, "missing", "Folien.docx"))).toBe(false);
    expect(existsSync(join(folder, "missing"))).toBe(false);
  });
});

describe.skipIf(process.platform === "win32")("elsewhere", () => {
  it("writes nothing: a colon would make a second file, not a stream", async () => {
    const file = join(folder, "Folien.docx");
    writeFileSync(file, "x");
    expect(await markFromInternet(file)).toBe(false);
    expect(readdirSync(folder)).toEqual(["Folien.docx"]);
  });
});
