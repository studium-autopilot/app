/**
 * Test support, imported only by tests: the deploy scripts in `scripts/` run by bash, as on the PC. On Windows that is Git Bash,
 * found next to git (`bash` there may be WSL's), as scripts/mac-env.test.mjs finds it. Its launcher (`bin/bash.exe`) reports a
 * bash that a signal killed as exit 0, so a test that needs such a status reads it from a `bash` the launcher started.
 */
import { execFileSync } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

export const bash =
  process.platform === "win32"
    ? join(execFileSync("git", ["--exec-path"], { encoding: "utf8" }).trim(), "..", "..", "..", "bin", "bash.exe")
    : "bash";

/** The scripts' folder, with forward slashes for bash. */
export const SCRIPTS = join(dirname(fileURLToPath(import.meta.url)), "..", "scripts").replaceAll("\\", "/");

/**
 * A `bash -c` script that runs the script `$0` with the folder `$1` first on PATH, and only if bash then finds the stand-in
 * `node` there (the scripts start wrangler and their helpers with `node`). `$1` goes on PATH as a POSIX path: bash splits PATH at
 * every colon, so `C:/…` would be two entries that name nothing.
 */
export const STAND_IN_FIRST = [
  'bin=$(cygpath -u "$1" 2> /dev/null) || bin=$1; PATH="$bin:$PATH"; shift',
  '[ "$(command -v node)" = "$bin/node" ] || { echo "not the stand-in: $(command -v node)" >&2; exit 99; }',
  'exec bash "$0" "$@"',
].join("\n");

/**
 * Guards against a stuck run for the tests that start bash or node: one run (`spawnSync`'s timeout) and one test (vitest's). Such
 * a run starts processes, and Git Bash forks for every command substitution and pipe, which a busy PC makes 10 to 50 times as
 * slow as an idle one: on 1.12.2026 tests of 1 to 4 s idle passed 30 s with two `npm test` at once. Nothing here waits on time.
 */
export const RUN_LIMIT_MS = 120_000;
export const TEST_LIMIT_MS = 300_000;

/** An address where nothing listens. */
export const NOWHERE = "127.0.0.1:9";

/**
 * The environment of a script run that reaches no Cloudflare API but `api` and finds no wrangler login but one in `home`.
 * Wrangler takes its login from `.wrangler` in the home folder (USERPROFILE on Windows), else from XDG_CONFIG_HOME, else on
 * Windows from %APPDATA%/xdg.config, where the PC's real login is: all four are `home`. It renews and revokes a login at
 * WRANGLER_AUTH_DOMAIN, and an API token would take over from any login. Verification of 22.11.2026 (C4-1): a test that left
 * these as they were could have run the rollback against production with the PC's login.
 */
export function isolated(home: string, api = `http://${NOWHERE}/client/v4`): NodeJS.ProcessEnv {
  const env: NodeJS.ProcessEnv = {
    ...process.env,
    HOME: home,
    USERPROFILE: home,
    XDG_CONFIG_HOME: home,
    APPDATA: home,
  };
  Object.assign(env, { CLOUDFLARE_API_BASE_URL: api, WRANGLER_AUTH_DOMAIN: NOWHERE, WRANGLER_SEND_METRICS: "false" });
  for (const name of ["CLOUDFLARE_API_TOKEN", "CLOUDFLARE_API_KEY", "CLOUDFLARE_EMAIL", "CLOUDFLARE_ACCOUNT_ID"])
    delete env[name];
  return env;
}
