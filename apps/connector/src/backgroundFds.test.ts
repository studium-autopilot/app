/**
 * phase3-common.sh keeps the run's own stdout and stderr as fds 8 and 9 for the exit trap (exitTrap.test.ts). A child that can
 * outlive a run killed outright (SIGKILL, a tool's timeout) must hold neither, or a `| tee` of the run's output stays open while
 * it runs, and `wrangler tail` never ends by itself. `wrangler()` closes both for the node it starts, but bash runs a call in the
 * background in a subshell of its own, which keeps every fd of the run. Verification of 22.11.2026 (C4-3): after a KILL, the pipe
 * stayed open until a stand-in tail ended. So each background call closes them as well. Here `node` is a stand-in that lists its
 * fds and waits until the run has listed its subshell's, and nothing can reach Cloudflare (`isolated`). A stand-in that slept a
 * second instead had, on a busy PC, ended with its subshell before the run listed it: `ls /proc/<pid>/fd` failed.
 */
import { spawnSync } from "node:child_process";
import { chmodSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { bash, isolated, RUN_LIMIT_MS, SCRIPTS, STAND_IN_FIRST, TEST_LIMIT_MS } from "./testingScripts";

vi.setConfig({ testTimeout: TEST_LIMIT_MS });

/**
 * Two background calls of `wrangler`, as deploy-phase3.sh made them before and since C4-3; once both stand-ins run, each
 * subshell's fds, then the stand-ins released (`$FDS/../go`). Each wait gives up after 250 rounds (a stuck run).
 */
const RUN = [
  'source "$1/phase3-common.sh"',
  'fds() { ls "/proc/$1/fd" | sort -n | paste -sd " " -; }',
  'wrangler tail x < /dev/null > /dev/null 2>&1 & plain=$!',
  'wrangler tail x < /dev/null > /dev/null 2>&1 8>&- 9>&- & closed=$!',
  'for _ in $(seq 250); do [ "$(ls "$FDS" | wc -l)" -lt 2 ] || break; sleep 0.1; done',
  'say "plain: $(fds "$plain")"; say "closed: $(fds "$closed")"',
  'touch "$FDS/../go"',
  "wait",
].join("\n");
/** The stand-in `node`: its fds into `$FDS/<pid>`, then it waits for the run's release. */
const STAND_IN = '#!/bin/sh\nls /proc/$$/fd | sort -n | paste -sd " " - > "$FDS/$$"\nfor _ in $(seq 250); do [ -e "$FDS/../go" ] && exit 0; sleep 0.1; done\n';

let dir = "";
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "background-fds-")).replaceAll("\\", "/");
  mkdirSync(`${dir}/bin`);
  mkdirSync(`${dir}/fds`);
  writeFileSync(`${dir}/bin/node`, STAND_IN);
  chmodSync(`${dir}/bin/node`, 0o755);
  writeFileSync(`${dir}/run.sh`, `${RUN}\n`);
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

const fds = (line: string | undefined) => (line ?? "").split(" ").map(Number);

describe("the run's own stdout and stderr in its background calls", () => {
  it("are closed in the subshell of a call that closes them, and only there; wrangler's node never has them", () => {
    const result = spawnSync(bash, ["-c", STAND_IN_FIRST, `${dir}/run.sh`, `${dir}/bin`, SCRIPTS], { env: { ...isolated(dir), FDS: `${dir}/fds` }, encoding: "utf8", timeout: RUN_LIMIT_MS });
    if (result.error) throw result.error;
    expect(result).toMatchObject({ status: 0, stderr: "" });
    expect(fds(/^plain: (.*)$/m.exec(result.stdout)?.[1])).toEqual(expect.arrayContaining([0, 1, 2, 8, 9]));
    const closed = fds(/^closed: (.*)$/m.exec(result.stdout)?.[1]);
    expect(closed).toEqual(expect.arrayContaining([0, 1, 2]));
    expect(closed).not.toContain(8);
    expect(closed).not.toContain(9);
    const nodes = readdirSync(`${dir}/fds`).map((name) => fds(readFileSync(`${dir}/fds/${name}`, "utf8").trim()));
    expect(nodes).toHaveLength(2);
    for (const node of nodes) expect(node.filter((fd) => fd === 8 || fd === 9)).toEqual([]);
  });

  it("is how deploy-phase3.sh starts each of its background calls", () => {
    const background = readFileSync(`${SCRIPTS}/deploy-phase3.sh`, "utf8").split("\n").filter((line) => /[^&]&\s*$/.test(line));
    expect(background.map((line) => line.trim().split(" ").slice(0, 2).join(" "))).toEqual(["wrangler dev", "wrangler tail", "wrangler dev"]);
    for (const line of background) expect(line).toMatch(/ 8>&- 9>&- &$/);
  });
});
