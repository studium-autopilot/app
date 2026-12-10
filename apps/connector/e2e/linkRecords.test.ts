/**
 * The e2e's records of the link it made (`linkRecords.ts`). The verification of 21.11.2026 (F2-1) found that a ledger append that
 * failed (a read-only file) ended `pair` before the state file and the id's line were written: the link stayed in D1 with its
 * credential nowhere, and the exit trap deleted nothing without saying so. It also found (F2-2) that a ledger whose last line had
 * no newline took the next id into that line, so step 6 no longer saw it.
 */
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { recordLink } from "./linkRecords";

const ID = "inventedE2eLinkId00001";
const STATE = JSON.stringify({ credential: "invented", key: "invented", connector: "http://127.0.0.1:8787/mcp" });
const NOW = new Date("2026-11-22T01:00:00.000Z");

let dir = "";
beforeEach(() => void (dir = mkdtempSync(join(tmpdir(), "link-records-"))));
afterEach(() => rmSync(dir, { recursive: true, force: true }));

describe("the e2e's records of its link", () => {
  it("prints the id before anything is written, then writes the state file and appends to the ledger", () => {
    const state = join(dir, "state.json");
    const ledger = join(dir, "ledger.txt");
    const lines: string[] = [];
    recordLink({ state, ledger, log: (line) => lines.push(`${line} (state ${existsSync(state)}, ledger ${existsSync(ledger)})`) }, ID, STATE, NOW);
    expect(lines).toEqual([`link ${ID} (state false, ledger false)`]);
    expect(readFileSync(state, "utf8")).toBe(STATE);
    expect(readFileSync(ledger, "utf8")).toBe(`${ID} 2026-11-22T01:00:00.000Z\n`);
  });

  it("keeps the state file and the printed id when the ledger can't be written", () => {
    const state = join(dir, "state.json");
    const ledger = join(dir, "ledger-is-a-folder");
    mkdirSync(ledger);
    const lines: string[] = [];
    expect(() => recordLink({ state, ledger, log: (line) => lines.push(line) }, ID, STATE, NOW)).toThrow();
    expect(lines).toEqual([`link ${ID}`]);
    expect(readFileSync(state, "utf8")).toBe(STATE);
  });

  it("still appends to the ledger when the state file can't be written", () => {
    const state = join(dir, "state-is-a-folder");
    mkdirSync(state);
    const ledger = join(dir, "ledger.txt");
    const lines: string[] = [];
    expect(() => recordLink({ state, ledger, log: (line) => lines.push(line) }, ID, STATE, NOW)).toThrow();
    expect(lines).toEqual([`link ${ID}`]);
    expect(readFileSync(ledger, "utf8")).toBe(`${ID} 2026-11-22T01:00:00.000Z\n`);
  });

  it("starts its ledger line on a new line when the file's last line has none (F2-2: a ledger saved by hand)", () => {
    const ledger = join(dir, "ledger.txt");
    const line = `${ID} 2026-11-22T01:00:00.000Z`;
    // The ids as step 6 of deploy-phase3.sh reads them: per line, `\r` removed, the id before the first space.
    const ids = () => readFileSync(ledger, "utf8").replace(/\r/g, "").split("\n").flatMap((row) => /^([A-Za-z0-9_-]{16,64})( .*)?$/.exec(row)?.[1] ?? []);
    const cases: [before: string, after: string][] = [
      ["olderE2eLinkId00000001 2026-11-21T20:00:00.000Z", `olderE2eLinkId00000001 2026-11-21T20:00:00.000Z\n${line}\n`],
      ["olderE2eLinkId00000001", `olderE2eLinkId00000001\n${line}\n`],
      ["olderE2eLinkId00000001 2026-11-21T20:00:00.000Z\r\n", `olderE2eLinkId00000001 2026-11-21T20:00:00.000Z\r\n${line}\n`],
      ["olderE2eLinkId00000001 2026-11-21T20:00:00.000Z\n", `olderE2eLinkId00000001 2026-11-21T20:00:00.000Z\n${line}\n`],
      ["", `${line}\n`],
    ];
    for (const [before, after] of cases) {
      writeFileSync(ledger, before);
      recordLink({ state: join(dir, "state.json"), ledger, log: () => undefined }, ID, STATE, NOW);
      expect(readFileSync(ledger, "utf8")).toBe(after);
      expect(ids()).toEqual(before === "" ? [ID] : ["olderE2eLinkId00000001", ID]);
    }
  });

  it("writes no ledger outside the deploy's run (Philip's demo link)", () => {
    recordLink({ state: join(dir, "state.json"), ledger: "", log: () => undefined }, ID, STATE, NOW);
    expect(existsSync(join(dir, "state.json"))).toBe(true);
    expect(readFileSync(join(dir, "state.json"), "utf8")).toBe(STATE);
  });
});
