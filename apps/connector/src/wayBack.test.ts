/**
 * `scripts/way-back.sh`, the version every stop of `deploy-phase3.sh` names as the way back. Verification of 22.11.2026 (C1-1):
 * a rerun after a run that had deployed read that run's code as "active before this run's deploy", so its stops named the
 * wrong rollback target. Each run here is a bash of its own with the script sourced and `wrangler deployments status` answered by
 * a stand-in; the record file is what carries over from one run to the next, as on the PC. Nothing reaches Cloudflare.
 */
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { bash, isolated, RUN_LIMIT_MS, SCRIPTS, TEST_LIMIT_MS } from "./testingScripts";

vi.setConfig({ testTimeout: TEST_LIMIT_MS });

const BEFORE = "e49fe3dc-0000-4000-8000-0000000000e4";
const DEPLOYED = "aaaaaaaa-0000-4000-8000-0000000000f1";
const AUTHOR = "author-never-printed@example.invalid";
const NO_DEPLOYMENT = "✘ [ERROR] Worker studium-autopilot-connector has no deployments";

type Status = { active: string } | { error: string } | { split: true };
type Run = { code: number | null; stdout: string; stderr: string; note: string };
/** A step of way-back.sh; step 4 putting a secret (its name); or (`other`) another run, at the same time, keeping its record now. */
type Step = "read" | "done" | "kept" | { secret: "PEPPER" | "INVITE" } | { other: string };
const bashOf = (step: Step) =>
  typeof step === "string" ? `way_back_${step}` : "secret" in step ? `way_back_secret ${step.secret}` : `printf '%s\\n' '${step.other}' > "$way_back_file"`;
/** Another run's record, as its step 3 writes it. */
const OTHERS = `${BEFORE} 2026-11-22T161400 0910472d`;

let dir = "";
let file = "";
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "way-back-")).replaceAll("\\", "/");
  file = `${dir}/connector-rollback-to`;
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

/**
 * One run of the deploy as far as the way back goes: the record loaded at its start, then `steps` in order. `racer`, another
 * run's record, appears in the moment between step 3's second read of the record and its write (its `git rev-parse`).
 */
function run(started: string, status: Status, steps: Step[], recordFile = file, racer = ""): Run {
  const answer = "active" in status ? { created_on: "2026-11-22T13:00:00Z", author_email: AUTHOR, versions: [{ version_id: status.active, percentage: 100 }] } : null;
  const split = { versions: [{ version_id: BEFORE, percentage: 60 }, { version_id: DEPLOYED, percentage: 40 }] };
  writeFileSync(`${dir}/status.json`, JSON.stringify("split" in status ? split : answer));
  const script = [
    'source "$0/phase3-common.sh"; source "$0/way-back.sh"',
    'way_back_file=$1 started=$2 out=$3',
    `wrangler() { if [ -n "$STATUS_ERROR" ]; then printf '%s\\n' "$STATUS_ERROR" >&2; return 1; fi; cat "$out/status.json"; }`,
    `[ -z "$RACER" ] || git() { printf '%s\\n' "$RACER" > "$way_back_file"; command git "$@"; }`,
    "way_back_load",
    ...steps.map(bashOf),
    'say "NOTE: ${stop_note:-}"',
  ].join("\n");
  const result = spawnSync(bash, ["-c", script, SCRIPTS, recordFile, started, dir], {
    env: { ...isolated(dir), STATUS_ERROR: "error" in status ? status.error : "", RACER: racer },
    encoding: "utf8",
    timeout: RUN_LIMIT_MS,
  });
  if (result.error) throw result.error;
  expect(`${result.stdout}${result.stderr}`).not.toContain(AUTHOR);
  return { code: result.status, stdout: result.stdout, stderr: result.stderr, note: /NOTE: (.*)/.exec(result.stdout)?.[1] ?? "" };
}

const record = () => (existsSync(file) ? readFileSync(file, "utf8").trim().split(" ") : null);
/** The version a note's rollback command names, as printed: it runs from the repo root on the PC (no global wrangler there). */
const rollbackTo = (note: string) => /`cd apps\/connector && npx wrangler rollback ([0-9a-f-]+)` from the repo root/.exec(note)?.[1] ?? null;

describe("the way back across runs", () => {
  it("keeps the version a first run read, so its rerun names that one and not the first run's own deploy", () => {
    const first = run("2026-11-22T161400", { active: BEFORE }, ["read"]);
    expect(first.code).toBe(0);
    expect(first.stdout).toContain(`active before this deploy: version ${BEFORE} (kept for a rerun in ${file})`);
    expect(rollbackTo(first.note)).toBe(BEFORE);
    expect(record()).toEqual([BEFORE, "2026-11-22T161400", expect.stringMatching(/^[0-9a-f]{7,40}$/)]);

    // The first run stopped after its deploy: the rerun finds that deploy active and still names the version before it.
    const rerun = run("2026-11-22T163000", { active: DEPLOYED }, ["read"]);
    expect(rerun.code).toBe(0);
    expect(rerun.stdout).toContain(`active now: version ${DEPLOYED}, an earlier run's deploy; the way back stays ${BEFORE} (${file})`);
    expect(rollbackTo(rerun.note)).toBe(BEFORE);
    expect(rerun.note).toContain("before the deploy of the run of 2026-11-22T161400 (commit ");
    expect(record()?.slice(0, 2)).toEqual([BEFORE, "2026-11-22T161400"]);
  });

  // Verification of 22.11.2026 (C2-4): after a deploy that failed outright, or after the printed rollback, the rerun called the
  // recorded version "an earlier run's deploy".
  it("says the active version is still or again the recorded one when it is, not an earlier run's deploy", () => {
    run("2026-11-22T161400", { active: BEFORE }, ["read"]);
    const rerun = run("2026-11-22T163000", { active: BEFORE }, ["read"]);
    expect(rerun.stdout).toContain(`active now: version ${BEFORE}, still or again the one from before the run of 2026-11-22T161400; it stays the way back (${file})`);
    expect(rerun.stdout).not.toContain("an earlier run's deploy");
    expect(rollbackTo(rerun.note)).toBe(BEFORE);
    expect(record()?.slice(0, 2)).toEqual([BEFORE, "2026-11-22T161400"]);
  });

  it("names the kept version from a rerun's start, before step 3 reads anything", () => {
    run("2026-11-22T161400", { active: BEFORE }, ["read"]);
    expect(rollbackTo(run("2026-11-22T163000", { error: "never asked" }, []).note)).toBe(BEFORE);
  });

  it("forgets it once a run reaches done, so the next run's way back is what is active then", () => {
    run("2026-11-22T161400", { active: BEFORE }, ["read"]);
    run("2026-11-22T163000", { active: DEPLOYED }, ["read", "done"]);
    expect(record()).toBeNull();
    const next = run("2026-11-23T090000", { active: DEPLOYED }, ["read"]);
    expect(rollbackTo(next.note)).toBe(DEPLOYED);
    expect(record()?.[0]).toBe(DEPLOYED);
  });

  it("keeps that a new Worker had no version before, and says so on the rerun", () => {
    const first = run("2026-11-22T161400", { error: NO_DEPLOYMENT }, ["read"]);
    expect(first.stdout).toContain("no version active before this deploy: a new Worker");
    expect(record()?.[0]).toBe("none");
    const rerun = run("2026-11-22T163000", { active: DEPLOYED }, ["read"]);
    expect(rollbackTo(rerun.note)).toBeNull();
    expect(rerun.note).toContain("No version was active before the deploy of the run of 2026-11-22T161400");
  });

  it("drops a kept version whose Worker is gone (no deployment now): there is nothing to go back to", () => {
    run("2026-11-22T161400", { active: BEFORE }, ["read"]);
    const after = run("2026-11-24T100000", { error: NO_DEPLOYMENT }, ["read"]);
    expect(after.stdout).toContain(`a new Worker (the way back an earlier run kept, ${BEFORE}, went with the Worker)`);
    expect(record()?.slice(0, 2)).toEqual(["none", "2026-11-24T100000"]);
    expect(after.note).toContain("No version was active before this run's deploy");
  });

  it("stops on a record it can't read, naming the file, before anything else", () => {
    writeFileSync(file, "a version, maybe\n");
    const result = run("2026-11-22T163000", { active: DEPLOYED }, ["read"]);
    expect(result.code).toBe(1);
    expect(result.stderr).toContain(`STOPPED: ${file} holds no '<version id or none> <time> <commit>' (a version, maybe)`);
    expect(result.stdout).not.toContain("NOTE:");
  });

  // Verification of 22.11.2026 (C2-5): a record written by hand from PowerShell (a BOM, CRLF) stopped a run, showing a line that
  // looked right, and a folder at the path stopped it with tr's error and no STOPPED line.
  it("reads a record written by hand with a BOM and CRLF, or CRLF only, as PowerShell writes it", () => {
    for (const text of [`\ufeff${OTHERS}\r\n`, `${OTHERS}\r\n`]) {
      writeFileSync(file, text);
      const rerun = run("2026-11-22T163000", { active: DEPLOYED }, ["read"]);
      expect(rerun.code).toBe(0);
      expect(rollbackTo(rerun.note)).toBe(BEFORE);
      expect(rerun.note).toContain("before the deploy of the run of 2026-11-22T161400 (commit 0910472d)");
    }
  });

  it("stops on a record in UTF-16 and on a folder at its path, saying why", () => {
    writeFileSync(file, Buffer.from(`\ufeff${OTHERS}\r\n`, "utf16le"));
    const utf16 = run("2026-11-22T163000", { active: DEPLOYED }, ["read"]);
    expect(utf16.code).toBe(1);
    expect(utf16.stderr).toContain(`STOPPED: ${file} is UTF-16 (PowerShell 5.1's \`>\` and Out-File write it so), not plain text`);
    rmSync(file);
    mkdirSync(file);
    const folder = run("2026-11-22T163000", { active: DEPLOYED }, ["read"]);
    expect(folder.code).toBe(1);
    expect(folder.stderr).toContain(`STOPPED: ${file} is a folder, not the way back a run that stopped after its deploy kept`);
    expect(folder.stdout).not.toContain("NOTE:");
  });

  it("shows what it can't read with the characters that aren't printable made visible", () => {
    writeFileSync(file, `${BEFORE}\t2026-11-22T161400 0910472d\n`);
    expect(run("2026-11-22T163000", { active: DEPLOYED }, ["read"]).stderr).toContain(`(${BEFORE}^I2026-11-22T161400 0910472d)`);
  });

  it("makes the record's folder on a PC that has none yet", () => {
    const fresh = `${dir}/studium-autopilot/connector-rollback-to`;
    expect(run("2026-11-22T161400", { active: BEFORE }, ["read"], fresh).code).toBe(0);
    expect(readFileSync(fresh, "utf8")).toMatch(new RegExp(`^${BEFORE} 2026-11-22T161400 [0-9a-f]{7,40}\\n$`));
  });

  it("stops before the deploy when the record can't be written, as a rerun would name the wrong version", () => {
    // Its folder can't be made: a file has that name.
    const result = run("2026-11-22T161400", { active: BEFORE }, ["read"], `${dir}/status.json/connector-rollback-to`);
    expect(result.code).toBe(1);
    expect(result.stderr).toContain("could not keep the way back in");
    expect(result.stderr).toContain("nothing was deployed");
  });

  it("stops on a split deployment, a rerun naming the kept version there too", () => {
    run("2026-11-22T161400", { active: BEFORE }, ["read"]);
    const result = run("2026-11-22T163000", { split: true }, ["read"]);
    expect(result.code).toBe(1);
    expect(result.stderr).toContain(`no single version at 100 % (${BEFORE} 60 %, ${DEPLOYED} 40 %)`);
    expect(rollbackTo(result.stderr)).toBe(BEFORE);
  });

  it("stops when the active version can't be read, keeping nothing", () => {
    const result = run("2026-11-22T161400", { error: "✘ [ERROR] Authentication error [code: 10000]" }, ["read"]);
    expect(result.code).toBe(1);
    expect(result.stderr).toContain("could not read the Worker's active version");
    expect(record()).toBeNull();
  });
});

// Verification of 22.11.2026 (C2-1): step 7's exit 3 says "the deploy stays", but its record stayed too, so a deploy weeks later
// named the version before the kept one, skipping the code that had served since.
describe("a deployed version that stays", () => {
  it("forgets the record on a stop after which the version stays, so a deploy weeks later names that version", () => {
    const stop = run("2026-11-22T161400", { active: BEFORE }, ["read", "kept"]);
    expect(record()).toBeNull();
    expect(stop.note).toContain(`The deployed version stays (docs/connector.md › Deploying › If step 7 stops): ${file} is removed, so the next deploy names it as the way back`);
    expect(stop.note).toContain(`should Philip undo it all the same, the version active before this run's deploy is \`cd apps/connector && npx wrangler rollback ${BEFORE}\``);

    const later = run("2026-12-15T090000", { active: DEPLOYED }, ["read"]);
    expect(later.stdout).toContain(`active before this deploy: version ${DEPLOYED} (kept for a rerun in ${file})`);
    expect(rollbackTo(later.note)).toBe(DEPLOYED);
    expect(record()?.slice(0, 2)).toEqual([DEPLOYED, "2026-12-15T090000"]);
  });

  it("forgets it when a rerun's step 7 keeps the version, naming the first run's way back only as the undo", () => {
    run("2026-11-22T161400", { active: BEFORE }, ["read"]);
    const rerun = run("2026-11-22T163000", { active: DEPLOYED }, ["read", "kept"]);
    expect(record()).toBeNull();
    expect(rerun.note).toContain("the version active before the deploy of the run of 2026-11-22T161400 (commit ");
    expect(rollbackTo(rerun.note)).toBe(BEFORE);
  });

  it("says on every other stop to delete the record if Philip keeps the version, a new Worker's too", () => {
    expect(run("2026-11-22T161400", { active: BEFORE }, ["read"]).note).toContain(`if the deployed version stays instead, delete ${file}, or the next deploy's stops name ${BEFORE}`);
    rmSync(file);
    expect(run("2026-11-22T161400", { error: NO_DEPLOYMENT }, ["read"]).note).toContain(`if the deployed version stays instead, delete ${file}, or the next deploy's stops say so too`);
  });

  it("keeps nothing in a dry run, which reads no way back", () => {
    const dry = run("2026-11-22T161400", { error: "never asked" }, ["kept"]);
    expect(dry.note).toBe("");
    expect(record()).toBeNull();
  });
});

// Verification of 22.11.2026 (C2-7): the printed `wrangler rollback <id>` found no wrangler on the PC, and a stop after step 4's
// `secret put` didn't say that the rollback goes past it, asking only in a terminal.
describe("the rollback command a stop prints", () => {
  it("runs as printed from the repo root, with the repo's wrangler", () => {
    expect(run("2026-11-22T161400", { active: BEFORE }, ["read"]).note).toContain(
      `The way back to the version active before this run's deploy is \`cd apps/connector && npx wrangler rollback ${BEFORE}\` from the repo root (Philip's call;`,
    );
  });

  it("says after step 4 put a secret that the rollback goes past it, and what that does to the invite's copy", () => {
    const pepper = run("2026-11-22T161400", { active: BEFORE }, ["read", { secret: "PEPPER" }]).note;
    expect(rollbackTo(pepper)).toBe(BEFORE);
    expect(pepper).toContain("This run put PEPPER (step 4): the rollback goes past that change, which wrangler asks about in a terminal and says yes to by itself without one, and the version that comes back may run with the values it had (docs/connector.md › HTTPS only).");
    rmSync(file);
    const both = run("2026-11-22T161400", { active: BEFORE }, ["read", { secret: "PEPPER" }, { secret: "INVITE" }, "kept"]).note;
    expect(both).toContain("The deployed version stays");
    expect(both).toContain("This run put PEPPER and INVITE (step 4)");
    expect(both).toContain("so ~/.studium-autopilot/connector-invite may not match the Worker's INVITE until a deploy with --rotate-invite");
  });

  // Verification of 22.11.2026 (C3-5): a rerun found the secrets the first run had put and put none, so its stops named the
  // same rollback without saying that it goes past them.
  it("says on a rerun's stops, from its start, that the first run put PEPPER and INVITE, and the record keeps only their names", () => {
    run("2026-11-22T161400", { active: BEFORE }, ["read", { secret: "PEPPER" }, { secret: "INVITE" }]);
    expect(record()).toEqual([BEFORE, "2026-11-22T161400", expect.stringMatching(/^[0-9a-f]{7,40}$/), "PEPPER,INVITE"]);
    const earlier = "The run of 2026-11-22T161400 (or a rerun after it) put PEPPER and INVITE (step 4): the rollback goes past that change";
    const invite = "so ~/.studium-autopilot/connector-invite may not match the Worker's INVITE until a deploy with --rotate-invite";
    for (const steps of [[], ["read"]] as Step[][]) {
      const rerun = run("2026-11-22T163000", { active: DEPLOYED }, steps);
      expect(rollbackTo(rerun.note)).toBe(BEFORE);
      expect(rerun.note).toContain(earlier);
      expect(rerun.note).toContain(invite);
    }
    expect(run("2026-11-22T163000", { active: DEPLOYED }, ["read", "kept"]).note).toContain(`The deployed version stays (docs/connector.md › Deploying › If step 7 stops): ${file} is removed`);
  });

  it("names this run beside the earlier one when a rerun puts one too, and keeps a rerun's put for the next rerun", () => {
    run("2026-11-22T161400", { active: BEFORE }, ["read", { secret: "INVITE" }]);
    const rotated = run("2026-11-22T163000", { active: DEPLOYED }, ["read", { secret: "PEPPER" }]).note;
    expect(rotated).toContain("This run and the run of 2026-11-22T161400 (or a rerun after it) put INVITE and PEPPER (step 4)");
    expect(record()?.slice(3)).toEqual(["INVITE,PEPPER"]);
    expect(run("2026-11-22T170000", { active: DEPLOYED }, ["read"]).note).toContain("The run of 2026-11-22T161400 (or a rerun after it) put INVITE and PEPPER (step 4)");

    rmSync(file);
    run("2026-11-22T161400", { active: BEFORE }, ["read"]);
    expect(run("2026-11-22T163000", { active: DEPLOYED }, ["read", { secret: "INVITE" }, { secret: "INVITE" }]).note).toContain("This run put INVITE (step 4)");
    expect(record()?.slice(3)).toEqual(["INVITE"]);
  });

  it("forgets the secrets with a record whose version went with the Worker, and reads a record without any", () => {
    run("2026-11-22T161400", { active: BEFORE }, ["read", { secret: "PEPPER" }]);
    const after = run("2026-11-24T100000", { error: NO_DEPLOYMENT }, ["read"]);
    expect(record()).toEqual(["none", "2026-11-24T100000", expect.stringMatching(/^[0-9a-f]{7,40}$/)]);
    expect(after.note).not.toContain("put PEPPER");
    writeFileSync(file, `${OTHERS}\n`);
    expect(run("2026-11-22T163000", { active: DEPLOYED }, ["read"]).note).not.toContain(" put ");
    writeFileSync(file, `${OTHERS} PEPPER,TOKEN\n`);
    expect(run("2026-11-22T163000", { active: DEPLOYED }, ["read"]).stderr).toContain(`STOPPED: ${file} holds no '<version id or none> <time> <commit>'`);
  });

  it("says nothing of secrets where no rollback is possible, or in a dry run", () => {
    expect(run("2026-11-22T161400", { error: NO_DEPLOYMENT }, ["read", { secret: "INVITE" }]).note).not.toContain("This run put");
    rmSync(file);
    expect(run("2026-11-22T161400", { error: "never asked" }, [{ secret: "INVITE" }]).note).toBe("");
  });
});

// Verification of 22.11.2026 (C2-3): a run started before another run kept its record, and read after that run's deploy, so it
// wrote that run's own code over the other's record, and every later stop named it.
describe("two runs at once", () => {
  it("reads the record again right before deciding, so a run started before another kept its own names that one's", () => {
    const late = run("2026-11-22T161500", { active: DEPLOYED }, [{ other: OTHERS }, "read"]);
    expect(late.stdout).toContain(`active now: version ${DEPLOYED}, an earlier run's deploy; the way back stays ${BEFORE}`);
    expect(rollbackTo(late.note)).toBe(BEFORE);
    expect(record()?.join(" ")).toBe(OTHERS);
  });

  it("makes its record only where none is, and stops before the deploy when another run made one in the same moment", () => {
    const late = run("2026-11-22T161500", { active: BEFORE }, ["read"], file, OTHERS);
    expect(late.code).toBe(1);
    expect(late.stderr).toContain(`STOPPED: another run kept its way back in ${file} at the same moment`);
    expect(late.stderr).toContain("nothing was deployed");
    expect(record()?.join(" ")).toBe(OTHERS);
  });
});
