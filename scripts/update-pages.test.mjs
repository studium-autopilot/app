import { execFile, execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { delimiter, join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

// update-pages.sh is bash; on Windows that is Git Bash, found next to git (`bash` there may be WSL's).
const windows = process.platform === "win32";
const bash = windows
  ? join(execFileSync("git", ["--exec-path"], { encoding: "utf8" }).trim(), "..", "..", "..", "bin", "bash.exe")
  : "bash";
const posix = (path) => path.replaceAll("\\", "/");
const script = posix(fileURLToPath(new URL("update-pages.sh", import.meta.url)));
const root = mkdtempSync(join(tmpdir(), "sa-update-pages-"));
const bin = join(root, "bin");
const COMMIT = "0123456789abcdef0123456789abcdef01234567";
const [A, B, C] = ["a", "b", "c"].map((letter) => `${letter.repeat(8)}-0000-4000-8000-000000000000`);

// Guards against a stuck run, not a slow one: one run of the script (execFile) and one test of up to three runs. Git Bash forks
// for every command substitution and pipe, which a busy PC makes many times as slow: with the PC at its memory limit (1.12.2026)
// a run passed 60 s. As in the connector's script tests (`apps/connector/src/testingScripts.ts`).
const RUN_LIMIT_MS = 120_000;
const TEST_LIMIT_MS = 400_000;

// Stands in for `npx --yes wrangler@… pages deploy <dir> …`: records what wrangler would get, then "deploys" <dir> to what
// the local server serves, unless FAKE_DEPLOY=0 (wrangler failed before Pages switched); exits FAKE_EXIT (a wrangler that
// failed or was killed after the switch).
mkdirSync(bin);
writeFileSync(
  join(bin, "npx"),
  `#!/usr/bin/env bash
printf '%s\\n' "$@" > "$FAKE_LOG.args"
echo "token=\${CLOUDFLARE_API_TOKEN-unset} account=\${CLOUDFLARE_ACCOUNT_ID-unset}" "key=\${CLOUDFLARE_API_KEY-unset}" \
  > "$FAKE_LOG.env"
if [ "\${FAKE_DEPLOY:-1}" = 1 ]; then rm -rf "$FAKE_SERVED"; cp -r "$(cygpath -u "$5")" "$FAKE_SERVED"; fi
exit "\${FAKE_EXIT:-0}"
`,
);
// The repo's own wrangler, when installed: hands its arguments to the fake above behind a marker, so a test sees which one ran.
writeFileSync(join(bin, "wrangler-local"), '#!/usr/bin/env bash\nexec "$(dirname "$0")/npx" --yes local "$@"\n');
// Git Bash's path converter; elsewhere paths are POSIX already.
if (!windows) writeFileSync(join(bin, "cygpath"), '#!/usr/bin/env bash\necho "$2"\n', { mode: 0o755 });
execFileSync(bash, ["-c", `chmod +x "${posix(bin)}"/*`]);

// The update address: serves the folder the last fake deploy wrote, as Pages serves its last deployment, and notes each request's
// path and expo-platform.
let served = "";
const asked = [];
const agents = [];
const server = createServer((request, response) => {
  asked.push(`${request.headers["expo-platform"]} ${request.url}`);
  agents.push(request.headers["user-agent"]);
  const file = join(served, decodeURIComponent(new URL(request.url, "http://x").pathname));
  if (!served || !existsSync(file)) return response.writeHead(404).end();
  response.writeHead(200, { "content-type": "application/json" }).end(readFileSync(file));
});
let address = "";
beforeAll(async () => {
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  address = `http://127.0.0.1:${server.address().port}`;
});
afterAll(() => {
  server.close();
  rmSync(root, { recursive: true, force: true });
});

let count = 0;
/** A scratch home and LOCALAPPDATA; the caller's environment holds Cloudflare credentials the script must never use. */
function machine() {
  const dir = join(root, `case-${++count}`);
  for (const sub of ["home", "local", "updates"]) mkdirSync(join(dir, sub), { recursive: true });
  served = join(dir, "served");
  const env = Object.fromEntries(Object.entries(process.env).filter(([name]) => !/^(path|cloudflare_.*)$/i.test(name)));
  const path = Object.entries(process.env).find(([name]) => name.toUpperCase() === "PATH")?.[1] ?? "";
  Object.assign(env, {
    PATH: `${bin}${delimiter}${path}`,
    HOME: posix(join(dir, "home")),
    LOCALAPPDATA: posix(join(dir, "local")),
    SA_PAGES_URL: address,
    FAKE_LOG: posix(join(dir, "wrangler")),
    FAKE_SERVED: posix(served),
    CLOUDFLARE_API_TOKEN: "caller-token",
    CLOUDFLARE_API_KEY: "caller-key",
    // None of the repo's: npx's fake runs, unless a test points this at wrangler-local.
    SA_WRANGLER_BIN: "",
  });
  return { dir, env, site: join(dir, "local", "studium-autopilot", "update-site") };
}

/** A signed update of `runtime` as update-manifest.mjs leaves it (only what the scripts read of it). */
function update(m, id, runtime) {
  const dir = join(m.dir, "updates", id);
  mkdirSync(join(dir, "bundles"), { recursive: true });
  writeFileSync(join(dir, "manifest.json"), JSON.stringify({ id, runtimeVersion: runtime }));
  writeFileSync(join(dir, "manifest.json.sig"), `sig="${id}-sig", keyid="main", alg="rsa-v1_5-sha256"\n`);
  writeFileSync(join(dir, "bundles", "ios.hbc"), id);
  return posix(dir);
}

/**
 * One run of the script for an update of iOS's runtime 4, or of Android's a1: its exit code, and whether `RUN_LIMIT_MS` killed it
 * (`killed`, `signal`: a stuck run).
 */
function run(m, id, { fresh = false, env = {}, platform = "ios" } = {}) {
  const runtime = platform === "ios" ? "4" : "a1";
  const args = [script, update(m, id, runtime), platform, runtime, COMMIT, ...(fresh ? ["--fresh-site"] : [])];
  return new Promise((resolve) =>
    execFile(bash, args, { env: { ...m.env, ...env }, encoding: "utf8", timeout: RUN_LIMIT_MS }, (error, stdout, stderr) =>
      resolve({ code: error ? error.code : 0, killed: error?.killed ?? false, signal: error?.signal ?? null, stdout, stderr }),
    ),
  );
}

/** That `result` ended by itself with `code`: a run the time limit killed reads as such, not as a wrong exit code. */
const exited = (result, code) => expect({ killed: result.killed, signal: result.signal, code: result.code }).toEqual({ killed: false, signal: null, code });

const servedId = (runtime = "4") => JSON.parse(readFileSync(join(served, `runtime-${runtime}`, "manifest.json"), "utf8")).id;
const updateFolders = (public_, runtime = "4") =>
  readdirSync(join(public_, `runtime-${runtime}`)).filter((name) => name !== "manifest.json").sort();

describe("update-pages.sh", () => {
  it("deploys the site at the root with wrangler's own login, not a token from the caller", { timeout: TEST_LIMIT_MS }, async () => {
    const m = machine();
    const result = await run(m, A, { fresh: true });
    expect(result.stderr).toBe("");
    exited(result, 0);
    const args = readFileSync(`${m.env.FAKE_LOG}.args`, "utf8").trim().split("\n");
    expect(args.slice(0, 4)).toEqual(["--yes", "wrangler@4.160.1", "pages", "deploy"]);
    expect(args.slice(5)).toEqual([
      ...["--project-name", "studium-autopilot", "--branch", "main"],
      ...["--commit-hash", COMMIT, "--commit-message", `update ${A} (01234567)`],
    ]);
    expect(readFileSync(`${m.env.FAKE_LOG}.env`, "utf8")).toBe("token=unset account=unset key=unset\n");
    // The manifest and update folders sit where app.config.ts's URL points: <address>/runtime-<n>/, no updates/ prefix.
    expect(readdirSync(served).sort()).toEqual(["_headers", "runtime-4"]);
    expect(servedId()).toBe(A);
    expect(readFileSync(join(served, "runtime-4", A, "bundles", "ios.hbc"), "utf8")).toBe(A);
    expect(existsSync(join(served, "runtime-4", A, "manifest.json"))).toBe(false);
    expect(readFileSync(join(served, "_headers"), "utf8")).toBe(
      [
        "/runtime-4/manifest.json",
        "  content-type: application/json",
        "  cache-control: no-cache",
        "  expo-protocol-version: 1",
        "  expo-sfv-version: 0",
        `  expo-signature: sig="${A}-sig", keyid="main", alg="rsa-v1_5-sha256"`,
        "",
      ].join("\n"),
    );
    expect(updateFolders(join(m.site, "public"))).toEqual([A]);
    expect(readdirSync(join(m.dir, "local", "studium-autopilot"))).toEqual(["update-site"]);
  });

  it("deploys with the repo's own wrangler when it is installed, not npx's", { timeout: TEST_LIMIT_MS }, async () => {
    const m = machine();
    exited(await run(m, A, { fresh: true, env: { SA_WRANGLER_BIN: posix(join(bin, "wrangler-local")) } }), 0);
    const args = readFileSync(`${m.env.FAKE_LOG}.args`, "utf8").trim().split("\n");
    expect(args.slice(0, 4)).toEqual(["--yes", "local", "pages", "deploy"]);
    expect(servedId()).toBe(A);
  });

  it("refuses while another run holds the site's lock, and leaves its lock alone", { timeout: TEST_LIMIT_MS }, async () => {
    const m = machine();
    exited(await run(m, A, { fresh: true }), 0);
    rmSync(`${m.env.FAKE_LOG}.args`);
    mkdirSync(`${m.site}.lock`);
    const result = await run(m, B);
    exited(result, 1);
    expect(result.stderr).toContain("another update-pages.sh holds");
    expect(existsSync(`${m.env.FAKE_LOG}.args`)).toBe(false);
    expect(existsSync(`${m.site}.lock`)).toBe(true);
    expect(servedId()).toBe(A);
  });

  it("gives wrangler the token and account of cloudflare.env when that file is there", { timeout: TEST_LIMIT_MS }, async () => {
    const m = machine();
    mkdirSync(join(m.env.HOME, ".studium-autopilot"));
    const file = `export CLOUDFLARE_API_TOKEN="file-token"\r\nCLOUDFLARE_ACCOUNT_ID='file-account'\r\n`;
    writeFileSync(join(m.env.HOME, ".studium-autopilot", "cloudflare.env"), file);
    const result = await run(m, A, { fresh: true });
    exited(result, 0);
    expect(readFileSync(`${m.env.FAKE_LOG}.env`, "utf8")).toBe("token=file-token account=file-account key=unset\n");
    // Only in wrangler's environment, never on a command line.
    expect(readFileSync(`${m.env.FAKE_LOG}.args`, "utf8")).not.toContain("file-token");
  });

  it("refuses a cloudflare.env without the account before it touches the site", { timeout: TEST_LIMIT_MS }, async () => {
    const m = machine();
    mkdirSync(join(m.env.HOME, ".studium-autopilot"));
    writeFileSync(join(m.env.HOME, ".studium-autopilot", "cloudflare.env"), "CLOUDFLARE_API_TOKEN=file-token\n");
    const result = await run(m, A, { fresh: true });
    exited(result, 1);
    expect(result.stderr).toContain("no CLOUDFLARE_ACCOUNT_ID in");
    expect(existsSync(`${m.env.FAKE_LOG}.args`)).toBe(false);
    expect(existsSync(join(m.dir, "local", "studium-autopilot"))).toBe(false);
  });

  it("asks the address after a wrangler that ended after the switch, and keeps the deployed copy", { timeout: TEST_LIMIT_MS }, async () => {
    const m = machine();
    exited(await run(m, A, { fresh: true }), 0);
    exited(await run(m, B, { env: { FAKE_EXIT: "1" } }), 1);
    expect(servedId()).toBe(B);
    const result = await run(m, C);
    exited(result, 0);
    expect(result.stdout).toContain(`the interrupted deploy of update ${B} (runtime 4) is live`);
    expect(servedId()).toBe(C);
    expect(updateFolders(served)).toEqual([B, C].sort());
    expect(updateFolders(join(m.site, "public"))).toEqual([B, C].sort());
  });

  it("drops the copy when the address still serves the kept site", { timeout: TEST_LIMIT_MS }, async () => {
    const m = machine();
    exited(await run(m, A, { fresh: true }), 0);
    exited(await run(m, B, { env: { FAKE_DEPLOY: "0", FAKE_EXIT: "1" } }), 1);
    const result = await run(m, C);
    exited(result, 0);
    expect(result.stdout).toContain(`the interrupted deploy of update ${B} (runtime 4) never went live`);
    expect(updateFolders(served)).toEqual([A, C].sort());
  });

  it("stops when the address serves nothing for the runtime, and names the root path to check", { timeout: TEST_LIMIT_MS }, async () => {
    const m = machine();
    exited(await run(m, A, { fresh: true }), 0);
    exited(await run(m, B, { env: { FAKE_DEPLOY: "0", FAKE_EXIT: "1" } }), 1);
    rmSync(served, { recursive: true });
    const result = await run(m, C);
    exited(result, 1);
    expect(result.stderr).toContain(`Pages serves nothing for runtime 4, which the interrupted deploy of update ${B} names.`);
    expect(result.stderr).toContain(`scripts/update-check.mjs ${address}/runtime-<n>/manifest.json (--platform android first`);
    expect(existsSync(`${m.site}.deploying`)).toBe(true);
  });

  it("adds Android's runtime beside iOS's in one site and one deploy", { timeout: TEST_LIMIT_MS }, async () => {
    const m = machine();
    exited(await run(m, A, { fresh: true }), 0);
    const result = await run(m, B, { platform: "android" });
    expect(result.stderr).toBe("");
    exited(result, 0);
    expect(readdirSync(served).sort()).toEqual(["_headers", "runtime-4", "runtime-a1"]);
    expect([servedId("4"), servedId("a1")]).toEqual([A, B]);
    expect(readFileSync(join(served, "runtime-a1", B, "bundles", "ios.hbc"), "utf8")).toBe(B);
    const headers = readFileSync(join(served, "_headers"), "utf8");
    expect(headers).toContain(`/runtime-4/manifest.json\n`);
    expect(headers).toContain(`/runtime-a1/manifest.json\n  content-type: application/json\n  cache-control: no-cache\n`);
    expect(headers).toContain(`  expo-signature: sig="${B}-sig", keyid="main", alg="rsa-v1_5-sha256"\n`);
    expect(updateFolders(join(m.site, "public"), "a1")).toEqual([B]);
    expect(updateFolders(join(m.site, "public"), "4")).toEqual([A]);
  });

  it("asks the address as Android after an interrupted Android deploy", { timeout: TEST_LIMIT_MS }, async () => {
    const m = machine();
    exited(await run(m, A, { fresh: true }), 0);
    exited(await run(m, B, { platform: "android", env: { FAKE_EXIT: "1" } }), 1);
    expect(readFileSync(`${m.site}.deploying`, "utf8")).toBe(`a1 ${B} android\n`);
    asked.length = 0;
    const result = await run(m, C);
    exited(result, 0);
    expect(result.stdout).toContain(`the interrupted deploy of update ${B} (runtime a1) is live`);
    expect(asked).toEqual(["android /runtime-a1/manifest.json"]);
    expect(agents.at(-1)).toBe("okhttp/4.9.2");
    expect([servedId("4"), servedId("a1")]).toEqual([C, B]);
  });

  it("asks as iOS for a marker from before Android's runtimes, and stops on one naming another platform", { timeout: TEST_LIMIT_MS }, async () => {
    const m = machine();
    exited(await run(m, A, { fresh: true }), 0);
    exited(await run(m, B, { env: { FAKE_DEPLOY: "0", FAKE_EXIT: "1" } }), 1);
    writeFileSync(`${m.site}.deploying`, `4 ${B}\n`);
    asked.length = 0;
    const result = await run(m, C);
    exited(result, 0);
    expect(asked).toEqual(["ios /runtime-4/manifest.json"]);
    expect(agents.at(-1)).toMatch(/^Studium%20Autopilot\/4 CFNetwork/);
    expect(result.stdout).toContain(`the interrupted deploy of update ${B} (runtime 4) never went live`);

    exited(await run(m, A, { env: { FAKE_DEPLOY: "0", FAKE_EXIT: "1" } }), 1);
    writeFileSync(`${m.site}.deploying`, `4 ${A} web\n`);
    const refused = await run(m, B);
    exited(refused, 1);
    expect(refused.stderr).toContain(`should read "<runtime> <update id> <platform>" but reads "4 ${A} web`);
  });

  it("refuses a platform it doesn't know before it touches anything", { timeout: TEST_LIMIT_MS }, async () => {
    const m = machine();
    const result = await new Promise((resolve) =>
      execFile(bash, [script, update(m, A, "4"), "web", "4", COMMIT, "--fresh-site"], { env: m.env, encoding: "utf8" }, (error) =>
        resolve(error?.code ?? 0),
      ),
    );
    expect(result).toBe(2);
    expect(existsSync(join(m.dir, "local", "studium-autopilot"))).toBe(false);
  });
});
