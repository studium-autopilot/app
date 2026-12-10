/**
 * The deploy scripts' exit trap (`on_exit` in `scripts/phase3-common.sh`): however a run ends, its stop names the way back once,
 * the cleanup runs to its end and the temp folder (the secrets while a run lasts) is gone, and the exit status is the stop's.
 * Verifications of 22.11.2026: a TERM after the deploy exited 130 past `die`, so no stop named the way back (C1-3); and with
 * stderr gone at the stop (Ctrl-C under `2>&1 | tee`, which kills tee too; a closed terminal; a full disk) the note's failed
 * write ended the trap under `set -e`, or SIGPIPE killed bash, before the cleanup: the temp folder stayed, the e2e's link too,
 * and the exit status was lost (C2-2). A signal while a function's call wrote to its log (`wrangler deploy > "$out/deploy.log"
 * 2>&1`, `secret put` into the temp folder) ran the trap inside that redirection, so the note went into the log, or was deleted
 * with the temp folder (C3-1). A second signal while the trap cleaned up ran its own trap's `exit 130` once the cleanup's child
 * ended, which ended the exit trap there: the temp folder stayed with the secrets, and the run's children ran on (C4-2). Each case
 * is a bash of its own with the real trap; the cleanup is a stand-in.
 */
import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { bash, isolated, RUN_LIMIT_MS, SCRIPTS, TEST_LIMIT_MS } from "./testingScripts";

vi.setConfig({ testTimeout: TEST_LIMIT_MS });

const NOTE = "The way back … is `cd apps/connector && npx wrangler rollback e49fe3dc-0000-4000-8000-0000000000e4` (Philip's call).";

/**
 * A run as deploy-phase3.sh sets its traps: the temp folder and wrangler's build folder made, then the stop `$2`. `call-<signal>`
 * and `put-<signal>` send the signal while bash waits on a child of `wrangler`, a function called as deploy-phase3.sh calls it:
 * its output to a log beside the run, or (as `put_secret`) into the temp folder. `again-<signal>` sends it, then again while the
 * cleanup waits on a child of its own (as on a second Ctrl-C during deploy-phase3.sh's DELETE of the e2e's link).
 */
const RUN = [
  'source "$0/phase3-common.sh"',
  'connector=$1 tmp=$1/tmp stop_note=$STOP_NOTE stop=$2',
  'mkdir -p "$tmp" "$connector/.wrangler"; printf x > "$tmp/invite.new"',
  "again() { sh -c 'kill -s \"$1\" \"$2\"; sleep 1' x \"${stop#*-}\" $$; }",
  'cleanup() { [ "${stop%-*}" != again ] || again; touch "$connector/cleanup-ran"; say "  cleanup: ran"; }',
  "trap 'on_exit cleanup' EXIT; exit_on_signals",
  // The child outlives the signal, so the trap runs while the call's redirection holds, as after a Ctrl-C during the deploy.
  "wrangler() { sh -c 'kill -s \"$1\" \"$2\"; sleep 1' x \"${stop#*-}\" $$; }",
  'put() { wrangler secret put "$1" > "$tmp/secret.log" 2>&1 || die "secret put $1 failed"; }',
  "case $2 in",
  '  TERM | INT | HUP) kill -s "$2" $$; say "not reached" ;; failed) false; say "not reached" ;; die) die "a step failed" ;;',
  '  again-*) kill -s "${2#*-}" $$; say "not reached" ;;',
  '  call-*) wrangler deploy --env="" > "$connector/deploy.log" 2>&1 || die "deploy failed"; say "not reached" ;;',
  '  put-*) put INVITE < "$tmp/invite.new"; say "not reached" ;;',
  "esac",
].join("\n");

/** Where the run's stderr goes: a file, closed, a full disk, or (`tee`) stdout and stderr a pipe whose reader is gone. */
const STDERR = { open: '2> "$1/stderr"', closed: "2>&-", full: "2> /dev/full", tee: "" } as const;
type How = keyof typeof STDERR;
type Signal = "TERM" | "INT" | "HUP";
type Stop = Signal | "failed" | "die" | "done" | `call-${Signal}` | `put-${Signal}` | `again-${Signal}`;

let dir = "";
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "exit-trap-")).replaceAll("\\", "/");
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

function stopped(how: How, stop: Stop) {
  // The dead pipe is made before the run, and waited for, so the reader is surely gone when the trap writes.
  const run = how === "tee" ? `exec > >(exit 0); wait $!; exec 2>&1\n${RUN}` : RUN;
  const outer = `bash -c "$RUN" "$0" "$1" "$2" ${STDERR[how]}; echo "exit $?"`;
  const result = spawnSync(bash, ["-c", outer, SCRIPTS, dir, stop], { env: { ...isolated(dir), RUN: run, STOP_NOTE: NOTE }, encoding: "utf8", timeout: RUN_LIMIT_MS });
  if (result.error) throw result.error;
  return result.stdout;
}

function end(how: How, stop: Stop) {
  const stdout = stopped(how, stop);
  return {
    code: Number(/exit (\d+)\s*$/.exec(stdout)?.[1]),
    stderr: how === "open" ? readFileSync(`${dir}/stderr`, "utf8") : null,
    cleaned: { cleanup: existsSync(`${dir}/cleanup-ran`), tmp: !existsSync(`${dir}/tmp`), wrangler: !existsSync(`${dir}/.wrangler`) },
  };
}

const ALL_CLEANED = { cleanup: true, tmp: true, wrangler: true };

describe("the exit trap with stderr open", () => {
  it.each(["TERM", "INT", "HUP"] as const)("names the way back after SIG%s, cleans up and exits 130", (signal) => {
    expect(end("open", signal)).toEqual({ code: 130, stderr: `STOPPED: SIG${signal} (exit 130)\n  ${NOTE}\n`, cleaned: ALL_CLEANED });
  });

  it.each(["TERM", "INT", "HUP"] as const)("cleans up to its end after SIG%s twice, the second while it cleans up", (signal) => {
    expect(end("open", `again-${signal}`)).toEqual({ code: 130, stderr: `STOPPED: SIG${signal} (exit 130)\n  ${NOTE}\n`, cleaned: ALL_CLEANED });
  });

  it("names it after a command that failed under set -e, and once after `die`, and not after a run that ended well", () => {
    expect(end("open", "failed")).toEqual({ code: 1, stderr: `STOPPED: a command failed (exit 1)\n  ${NOTE}\n`, cleaned: ALL_CLEANED });
    expect(end("open", "die")).toEqual({ code: 1, stderr: `STOPPED: a step failed\n  ${NOTE}\n`, cleaned: ALL_CLEANED });
    expect(end("open", "done")).toEqual({ code: 0, stderr: "", cleaned: ALL_CLEANED });
  });
});

describe("the exit trap when stderr can't be written", () => {
  const cases: [How, Stop, number][] = [
    ["tee", "INT", 130],
    ["tee", "again-INT", 130],
    ["tee", "TERM", 130],
    ["tee", "die", 1],
    ["tee", "failed", 1],
    ["closed", "HUP", 130],
    ["closed", "die", 1],
    ["closed", "failed", 1],
    ["full", "TERM", 130],
    ["full", "die", 1],
    ["full", "failed", 1],
  ];
  it.each(cases)("stderr %s, stop %s: the cleanup runs to its end and the exit status is %i", (how, stop, code) => {
    expect(end(how, stop)).toEqual({ code, stderr: null, cleaned: ALL_CLEANED });
  });
});

describe("the exit trap during a call that writes to its log", () => {
  const log = () => (existsSync(`${dir}/deploy.log`) ? readFileSync(`${dir}/deploy.log`, "utf8") : null);

  it.each(["TERM", "INT", "HUP"] as const)("names the way back on the run's stderr after SIG%s, not in the call's log", (signal) => {
    const stdout = stopped("open", `call-${signal}`);
    expect(readFileSync(`${dir}/stderr`, "utf8")).toBe(`STOPPED: SIG${signal} (exit 130)\n  ${NOTE}\n`);
    expect(stdout).toBe("  cleanup: ran\nexit 130\n");
    expect(log()).toBe("");
  });

  it("names it on stderr when the call writes into the temp folder, which the trap deletes (secret put)", () => {
    expect(end("open", "put-TERM")).toEqual({ code: 130, stderr: `STOPPED: SIGTERM (exit 130)\n  ${NOTE}\n`, cleaned: ALL_CLEANED });
  });

  const cases: [How, Signal][] = [
    ["closed", "HUP"],
    ["closed", "TERM"],
    ["full", "TERM"],
    ["tee", "INT"],
  ];
  it.each(cases)("stderr %s, SIG%s: nothing goes into the call's log, the cleanup runs to its end and the exit status is 130", (how, signal) => {
    expect(end(how, `call-${signal}`)).toEqual({ code: 130, stderr: null, cleaned: ALL_CLEANED });
    expect(log()).toBe("");
  });
});
