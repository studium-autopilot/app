import { copyFileSync, mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { execFileSync, spawnSync } from "node:child_process";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, describe, expect, it } from "vitest";

// The scripts are bash; on Windows that is Git Bash, found next to git (`bash` there may be WSL's).
const bash =
  process.platform === "win32"
    ? join(execFileSync("git", ["--exec-path"], { encoding: "utf8" }).trim(), "..", "..", "..", "bin", "bash.exe")
    : "bash";
const posix = (path) => path.replaceAll("\\", "/");
const scratch = mkdtempSync(join(tmpdir(), "sa-safe-name-"));
afterAll(() => rmSync(scratch, { recursive: true, force: true }));

// A repo of its own holding only the scripts under test: a name they wrongly took would end at the missing mac-build-sim.sh,
// never in a real build.
const repo = join(scratch, "repo");
mkdirSync(join(repo, "scripts"), { recursive: true });
for (const name of ["safe-name.sh", "mac-lock.sh", "mac-env.sh", "mac-sim-run.sh"]) {
  copyFileSync(fileURLToPath(new URL(name, import.meta.url)), join(repo, "scripts", name));
}
execFileSync("git", ["init", "-q"], { cwd: repo });

// Values go in through the environment: Windows' command line drops a quote or a line break on its way into Git Bash.
const sh = (script, env = {}) => {
  const result = spawnSync(bash, ["-c", script], {
    cwd: repo,
    env: { ...process.env, SA_MAC: "local", HOME: posix(scratch), SA_PC_CACHE: posix(join(scratch, "cache")), ...env },
    encoding: "utf8",
    timeout: 60_000,
  });
  if (result.error) throw result.error;
  return result;
};

// Each of these would reach a command line on the Mac or oracle, or a path outside the folder meant for it.
const UNSAFE = ["../x", "..", ".", "a b", "x';touch /tmp/pwned;'", "$(id)", "a/b", "", "a\nb"];

describe("sa_safe_name", () => {
  it.each(["studium-autopilot", "20261209-180000", "a1", "6", "aaaaaaaa-0000-4000-8000-000000000000", "v1.2_x"])("takes %j", (name) => {
    expect(sh('. scripts/safe-name.sh && sa_safe_name thing "$VALUE" && echo taken', { VALUE: name }).stdout).toBe("taken\n");
  });

  it.each(UNSAFE)("refuses %j with exit 2, naming what it was", (name) => {
    const result = sh('. scripts/safe-name.sh && sa_safe_name thing "$VALUE" && echo taken', { VALUE: name });
    expect(result.status).toBe(2);
    expect(result.stdout).toBe("");
    expect(result.stderr).toContain("thing may hold only letters");
  });
});

describe("the Mac scripts", () => {
  it("refuse a lock name that isn't a plain name before anything reaches the Mac", () => {
    const result = sh(". scripts/mac-lock.sh && echo sourced", { SA_LOCK_NAME: "x'; touch pwned; '" });
    expect(result.status).toBe(2);
    expect(result.stderr).toContain("SA_LOCK_NAME may hold only letters");
    expect(sh(". scripts/mac-lock.sh && echo sourced").stdout).toBe("sourced\n");
  });

  it.each(["../../x", "a'b", "x;id"])("refuse the run name %j before the run starts", (name) => {
    const result = sh('bash scripts/mac-sim-run.sh --name "$VALUE" < /dev/null', { VALUE: name });
    expect(result.status).toBe(2);
    expect(result.stderr).toContain("--name may hold only letters");
  });
});
