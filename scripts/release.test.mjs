import { execFile, execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, describe, expect, it } from "vitest";

// release.sh is bash; on Windows that is Git Bash, found next to git (`bash` there may be WSL's). Its plain `usr/bin/bash.exe`, not
// the launcher in `bin/`: the launcher puts Git's `/mingw64/bin` and `/usr/bin` before the PATH it is given, so Git's own `tar`
// would shadow the fake below. Those two folders go after the fake instead, as the launcher would order them.
const windows = process.platform === "win32";
const git = windows ? join(execFileSync("git", ["--exec-path"], { encoding: "utf8" }).trim(), "..", "..", "..") : "";
const bash = windows ? join(git, "usr", "bin", "bash.exe") : "bash";
const tools = windows ? [join(git, "mingw64", "bin"), join(git, "usr", "bin")] : [];
const posix = (path) => path.replaceAll("\\", "/");
const script = posix(fileURLToPath(new URL("release.sh", import.meta.url)));
const repo = fileURLToPath(new URL("..", import.meta.url));
const root = mkdtempSync(join(tmpdir(), "sa-release-"));
const bin = join(root, "bin");
afterAll(() => rmSync(root, { recursive: true, force: true }));

/** The environment with the fakes in `bin` first on PATH, then the tools of Git Bash on Windows, then the caller's PATH. */
function withFakes(extra) {
  const env = Object.fromEntries(Object.entries(process.env).filter(([name]) => !/^path$/i.test(name)));
  const path = Object.entries(process.env).find(([name]) => name.toUpperCase() === "PATH")?.[1] ?? "";
  return { ...env, PATH: [bin, ...tools, path].join(delimiter), ...extra };
}

// Git Bash forks for every command substitution and pipe, which a busy PC makes many times as slow (update-pages.test.mjs).
const RUN_LIMIT_MS = 120_000;

// Stands in for the `tar` that unpacks the commit into the export folder: the first step after the arguments are read. It notes
// that the run got there and stops it, so no npm ci, export or build follows.
mkdirSync(bin);
writeFileSync(join(bin, "tar"), '#!/usr/bin/env bash\necho "$3" > "$FAKE_EXPORTED"\nexit 97\n');
execFileSync(bash, ["-c", `chmod +x "${posix(bin)}"/*`], { env: withFakes({}) });

let count = 0;
/** One run of release.sh from the repo with `args`, its export folder in a scratch dir: exit code, stderr, whether it exported. */
function run(args) {
  const dir = join(root, `case-${++count}`);
  mkdirSync(dir);
  const env = withFakes({ SA_PC_CACHE: posix(dir), FAKE_EXPORTED: posix(join(dir, "exported")) });
  return new Promise((resolve) =>
    execFile(bash, [script, ...args], { cwd: repo, env, encoding: "utf8", timeout: RUN_LIMIT_MS }, (error, _stdout, stderr) =>
      resolve({ code: error ? error.code : 0, stderr, exported: existsSync(join(dir, "exported")), dir }),
    ),
  );
}

describe("release.sh arguments", () => {
  // `update <commit> --platform android` ran as an iOS update: everything after the commit was dropped, so without --dry-run it
  // published the commit to every installed iOS app (U-2).
  it.each([
    [["update", "HEAD", "--platform", "android"], "--platform android"],
    [["update", "--dry-run", "HEAD", "--platform", "android"], "--platform android"],
    [["update", "--platform", "android", "HEAD", "--dry-run"], "--dry-run"],
    [["update", "HEAD", "--dry-run"], "--dry-run"],
    [["update", "--platform", "ios", "HEAD", "--fresh-site"], "--fresh-site"],
    [["update", "HEAD", "HEAD~1"], "HEAD~1"],
    [["build", "HEAD", "--older-runtime"], "--older-runtime"],
    [["build", "HEAD", "--platform", "android"], "--platform android"],
    [["fingerprint", "HEAD", "HEAD~1"], "HEAD~1"],
  ])("refuses %j, naming what follows the commit", { timeout: RUN_LIMIT_MS }, async (args, extra) => {
    const { dir: _, ...result } = await run(args);
    expect(result).toEqual({ code: 2, stderr: `nothing may follow the commit HEAD, options go before it: ${extra}\n`, exported: false });
  });

  // A misspelt option was taken as the commit and ended in git's "Needed a single revision" (U-3).
  it.each([
    [["update", "--platfrom", "android"], "update has no option --platfrom"],
    [["update", "--platform=android"], "update has no option --platform=android"],
    [["build", "--platfrom", "android"], "build has no option --platfrom"],
  ])("refuses %j, naming the option", { timeout: RUN_LIMIT_MS }, async (args, message) => {
    const { dir: _, ...result } = await run(args);
    expect(result).toEqual({ code: 2, stderr: `${message}\n`, exported: false });
  });

  it.each([[["update", "--dry-run", "--platform", "android", "HEAD"]], [["update", "HEAD"]], [["update"]], [["build", "--older-runtime"]], [["build", "--platform", "android", "--older-runtime", "HEAD"]]])(
    "goes on to the export with %j",
    { timeout: RUN_LIMIT_MS },
    async (args) => {
      expect((await run(args)).exported).toBe(true);
    },
  );

  // A fixed export folder was emptied by a second run while the first still built from it.
  it("exports into a folder of its own under SA_PC_CACHE and removes it when the run ends", { timeout: RUN_LIMIT_MS }, async () => {
    const result = await run(["update", "HEAD"]);
    expect(result.exported).toBe(true);
    expect(readdirSync(result.dir).filter((name) => name.startsWith("release"))).toEqual([]);
  });
});
