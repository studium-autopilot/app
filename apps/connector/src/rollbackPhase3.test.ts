/**
 * `scripts/rollback-phase3.sh` deletes the Worker, then D1, and removes the way back's record (way-back.sh) between the two.
 * Verification of 22.11.2026 (C3-6): with a folder at the record's path, `--yes` deleted the Worker, then stopped on rm's error
 * with D1 left behind, and every rerun stopped the same way. It now finds such a path before anything is deleted.
 * Here `node` is a stand-in that only notes it was called, so neither wrangler nor a Cloudflare helper can start, and the script
 * runs only once bash finds that stand-in first. Should it find the real one all the same, the run has no wrangler login and no
 * Cloudflare API to reach (`isolated`). Verification of 22.11.2026 (C4-1): the stand-in's folder went onto PATH as `C:/…`, which
 * bash splits at the colon; it was found only through the `$HOME/bin` Git Bash adds, and with another HOME the test's own
 * command ran the real rollback with the PC's login.
 */
import { spawnSync } from "node:child_process";
import { chmodSync, existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { bash, isolated, RUN_LIMIT_MS, SCRIPTS, STAND_IN_FIRST, TEST_LIMIT_MS } from "./testingScripts";

vi.setConfig({ testTimeout: TEST_LIMIT_MS });

let dir = "";
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "rollback-phase3-"));
  mkdirSync(join(dir, "bin"));
  writeFileSync(join(dir, "bin", "node"), `#!/bin/sh\ntouch '${join(dir, "node-ran").replaceAll("\\", "/")}'\nexit 1\n`);
  chmodSync(join(dir, "bin", "node"), 0o755);
  // The script runs in Git Bash, whose cygpath makes LOCALAPPDATA a POSIX path; off Windows (CI) the path is one already, and
  // without a stand-in the script would stop on "cygpath: command not found" before it checks anything.
  if (process.platform !== "win32") {
    writeFileSync(join(dir, "bin", "cygpath"), '#!/bin/sh\nfor a; do last=$a; done\nprintf "%s\\n" "$last"\n');
    chmodSync(join(dir, "bin", "cygpath"), 0o755);
  }
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

/** rollback-phase3.sh with `args`, LOCALAPPDATA as given (undefined: unset), and the stand-in `node`. */
function rollback(args: string[], localAppData: string | undefined) {
  const env = isolated(dir);
  delete env.LOCALAPPDATA;
  if (localAppData !== undefined) env.LOCALAPPDATA = localAppData;
  const result = spawnSync(bash, ["-c", STAND_IN_FIRST, `${SCRIPTS}/rollback-phase3.sh`, join(dir, "bin"), ...args], { env, encoding: "utf8", timeout: RUN_LIMIT_MS });
  if (result.error) throw result.error;
  return { code: result.status, stderr: result.stderr, nodeRan: existsSync(join(dir, "node-ran")) };
}

describe("rollback-phase3.sh before it deletes anything", () => {
  it("stops on a folder at the way back's path, saying so, before a single command runs", () => {
    mkdirSync(join(dir, "studium-autopilot", "connector-rollback-to"), { recursive: true });
    for (const args of [["--yes"], []]) {
      const result = rollback(args, dir);
      expect(result.code).toBe(1);
      expect(result.stderr).toMatch(/^STOPPED: .*\/studium-autopilot\/connector-rollback-to is a folder, not the way back a stopped deploy kept, which this removes with the Worker: delete it, then run again; nothing was deleted\n$/);
      expect(result.nodeRan).toBe(false);
    }
  });

  it("stops without LOCALAPPDATA, which names that path", () => {
    expect(rollback(["--yes"], undefined)).toEqual({
      code: 1,
      stderr: "STOPPED: LOCALAPPDATA isn't set (Git Bash on the PC sets it), so the way back a stopped deploy kept can't be found: nothing was deleted\n",
      nodeRan: false,
    });
  });

  it("goes on to its first command with a record that is a file, or none: preflight, which the stand-in stops", () => {
    const preflight = { code: 1, stderr: "STOPPED: expected the repo's wrangler 4.157.0 (npm ci)\n", nodeRan: true };
    mkdirSync(join(dir, "studium-autopilot"));
    expect(rollback(["--yes"], dir)).toEqual(preflight);
    writeFileSync(join(dir, "studium-autopilot", "connector-rollback-to"), "none 2026-11-22T161400 0910472d\n");
    expect(rollback(["--yes"], dir)).toEqual(preflight);
  });
});
