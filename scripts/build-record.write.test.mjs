// build-record.mjs's write of a record file (`writeRecord`); what goes into a record: build-record.test.mjs.
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { writeRecord } from "./build-record.mjs";

const folders = [];
afterAll(() => folders.forEach((folder) => rmSync(folder, { recursive: true, force: true })));

describe("writeRecord", () => {
  // A fixed `<record>.new` was shared by every run: one left by a crash (here a folder) stopped the next, and two runs at once
  // wrote into the same file.
  it("writes through a name of its own, past a leftover <record>.new, and leaves nothing beside the record", () => {
    const folder = mkdtempSync(join(tmpdir(), "sa-build-record-write-"));
    folders.push(folder);
    const file = join(folder, "runtime-9.json");
    mkdirSync(`${file}.new`);
    writeRecord(file, { fingerprints: { ios: "x" } });
    expect(JSON.parse(readFileSync(file, "utf8"))).toEqual({ fingerprints: { ios: "x" } });
    expect(readdirSync(folder).sort()).toEqual(["runtime-9.json", "runtime-9.json.new"]);
  });
});
