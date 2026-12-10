import { execFile, execFileSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { appendEntry, LEDGER_FILE } from "./release-ledger.mjs";

// release-train.sh end to end in a scratch repo with an origin of its own: the real script, gates and build-order check, with
// release.sh, testflight-check.mjs, gh and npm replaced by fakes that note how they were called. Nothing here can publish.
const windows = process.platform === "win32";
const bash = windows ? join(execFileSync("git", ["--exec-path"], { encoding: "utf8" }).trim(), "..", "..", "..", "bin", "bash.exe") : "bash";
const posix = (path) => path.replaceAll("\\", "/");
const repoRoot = fileURLToPath(new URL("..", import.meta.url));
const root = mkdtempSync(join(tmpdir(), "sa-release-train-"));
const src = join(root, "src");
const bin = join(root, "bin");
afterAll(() => rmSync(root, { recursive: true, force: true }));
// Git Bash forks for every command substitution and pipe, which a busy PC makes many times as slow (update-pages.test.mjs).
const RUN_LIMIT_MS = 120_000;

const REAL = [
  "scripts/release-train.sh",
  "scripts/release-train.mjs",
  "scripts/release-ledger.mjs",
  "scripts/release-sources.mjs",
  "scripts/build-order.mjs",
  "scripts/update-agents.mjs",
  "scripts/asc-api.mjs",
  "apps/desktop/scripts/installer.mjs",
];

// Fake testflight-check.mjs: exports compareVersions for release-train.mjs and implements CLI audience/version gates.
const FAKE_TF = `import { appendFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
export function compareVersions(a, b) {
  const x = a.split(".").map(Number), y = b.split(".").map(Number);
  for (let i = 0; i < Math.max(x.length, y.length); i++) { const d = (x[i] ?? 0) - (y[i] ?? 0); if (d !== 0) return d; }
  return 0;
}
export async function fetchBetaGroups() { return []; }
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  appendFileSync(process.env.FAKE_LOG, \`testflight-check \${args.join(" ")}\\n\`);
  if (args[0] === "audience" && process.env.FAKE_AUDIENCE_FAIL) { console.error(process.env.FAKE_AUDIENCE_FAIL); process.exit(1); }
  if (args[0] === "version" && process.env.FAKE_VERSION_FAIL) { console.error(process.env.FAKE_VERSION_FAIL); process.exit(1); }
}
`;

const FAKE_RELEASE = `#!/usr/bin/env bash
echo "release.sh $*" >> "$FAKE_LOG"
case "$1" in
fingerprint) printf 'exported\\nios: runtime 7, fingerprint aaa (%s)\\nandroid: runtime a3, fingerprint bbb (%s)\\n' "$FAKE_IOS" "$FAKE_ANDROID" ;;
build)
  [ "$*" != "\${FAKE_FAIL:-}" ] || { echo "build failed" >&2; exit 1; }
  if [ "$2" = "--platform" ] && [ "$3" = "android" ]; then
    mkdir -p artifacts/android
    echo apk > "artifacts/android/studium-autopilot-6-\${4:0:8}.apk"
    node scripts/release-ledger.mjs artifacts/builds add android-binary runtime=a3 versionCode=6 version=1.0.5 "commit=$4" > /dev/null
  else
    node scripts/release-ledger.mjs artifacts/builds add ios-binary runtime=7 build=16 version=1.0.5 "commit=$2" > /dev/null
  fi
  ;;
esac
`;

const FAKE_NPM = `#!/usr/bin/env bash
echo "npm $*" >> "$FAKE_LOG"
if [ "$1 $2" = "run dist:store" ]; then
  [ -z "\${FAKE_STORE_FAILS:-}" ] || { echo "dist:store failed" >&2; exit 1; }
  mkdir -p artifacts/desktop && echo package > "artifacts/desktop/Studium-Autopilot-1.0.5-$(git rev-parse --short=10 HEAD).appx"
fi
`;

const git = (...args) => execFileSync("git", args, { cwd: src, encoding: "utf8" }).trim();
let main;
let side;

beforeAll(() => {
  for (const file of REAL) {
    mkdirSync(dirname(join(src, file)), { recursive: true });
    copyFileSync(join(repoRoot, file), join(src, file));
  }
  writeFileSync(join(src, "scripts/testflight-check.mjs"), FAKE_TF);
  writeFileSync(join(src, "scripts/release.sh"), FAKE_RELEASE);
  mkdirSync(join(src, "apps/mobile"), { recursive: true });
  writeFileSync(join(src, "apps/mobile/app.config.ts"), 'const RUNTIME_VERSION = "7";\n  version: "1.0.5",\n  android: {\n    runtimeVersion: "a3",\n');
  writeFileSync(join(src, ".gitignore"), "artifacts/\nnode_modules/\n");
  mkdirSync(bin);
  writeFileSync(join(bin, "npm"), FAKE_NPM);
  writeFileSync(join(bin, "gh"), '#!/usr/bin/env bash\necho "gh $*" >> "$FAKE_LOG"\ncat "$FAKE_RUNS"\n');
  execFileSync(bash, ["-c", `chmod +x "${posix(bin)}"/*`]);
  execFileSync("git", ["init", "-q", "-b", "main", src]);
  git("-c", "user.name=t", "-c", "user.email=t@example.invalid", "-c", "commit.gpgsign=false", "add", ".");
  git("-c", "user.name=t", "-c", "user.email=t@example.invalid", "-c", "commit.gpgsign=false", "commit", "-q", "-m", "main");
  main = git("rev-parse", "HEAD");
  execFileSync("git", ["init", "-q", "--bare", join(root, "origin.git")]);
  git("remote", "add", "origin", posix(join(root, "origin.git")));
  git("push", "-q", "origin", "main");
  git("-c", "user.name=t", "-c", "user.email=t@example.invalid", "-c", "commit.gpgsign=false", "commit", "-q", "--allow-empty", "-m", "side");
  side = git("rev-parse", "HEAD");
  git("checkout", "-q", "--detach", main);
});

let count = 0;
function train(args, { runs = [{ status: "completed", conclusion: "success", url: "u" }], ios = "no build recorded", android = "no build recorded", env = {} } = {}) {
  const dir = join(root, `case-${++count}`);
  mkdirSync(dir);
  const log = join(dir, "log");
  writeFileSync(log, "");
  writeFileSync(join(dir, "runs.json"), JSON.stringify(runs));
  rmSync(join(src, "artifacts"), { recursive: true, force: true });
  mkdirSync(join(src, "artifacts/builds"), { recursive: true });
  env.before?.();
  const path = Object.entries(process.env).find(([name]) => name.toUpperCase() === "PATH")?.[1] ?? "";
  const vars = Object.fromEntries(Object.entries(process.env).filter(([name]) => !/^path$/i.test(name)));
  Object.assign(vars, { PATH: `${bin}${delimiter}${path}`, SA_PC_CACHE: posix(dir), FAKE_LOG: posix(log), FAKE_RUNS: posix(join(dir, "runs.json")), FAKE_IOS: ios, FAKE_ANDROID: android }, env.vars);
  return new Promise((resolve) =>
    execFile(bash, ["scripts/release-train.sh", ...args], { cwd: src, env: vars, encoding: "utf8", timeout: RUN_LIMIT_MS }, (error, stdout, stderr) => {
      const ledgerFile = join(src, "artifacts/builds", LEDGER_FILE);
      resolve({
        code: error ? error.code : 0,
        stdout,
        stderr,
        asked: readFileSync(log, "utf8").trim().split("\n").filter(Boolean),
        ledger: existsSync(ledgerFile) ? readFileSync(ledgerFile, "utf8").trim().split("\n").map((line) => JSON.parse(line)) : [],
        shipped: existsSync(join(src, "artifacts/desktop")) ? readdirSync(join(src, "artifacts/desktop")) : [],
      });
    }),
  );
}

describe("release-train.sh", () => {
  const gates = (commit) => [
    `gh run list --commit ${commit} --workflow checks.yml --json status,conclusion,url --limit 20`,
    "testflight-check audience",
    "testflight-check version 1.0.5",
    `release.sh fingerprint ${commit}`,
    "npm ci --no-audit --no-fund --loglevel=error",
    "npm run dist:store",
  ];

  it("dry run: runs all gates and builds Windows Store package in scratch, never builds Android/iOS, publishes no OTA, writes no ledger", { timeout: RUN_LIMIT_MS }, async () => {
    const result = await train(["--dry-run", main]);
    expect(result.stderr).toBe("");
    expect(result.code).toBe(0);
    expect(result.asked).toEqual(gates(main));
    expect(result.asked.some((line) => line.startsWith("release.sh update"))).toBe(false);
    expect(result.ledger).toEqual([]);
    expect(result.shipped).toEqual([]);
    expect(result.stdout).toContain("dry run: nothing sent or recorded");
    expect(result.stdout).toContain("1. Test 1.0.5 first (Philip only):");
  });

  it("a train builds Windows, Android and Philip's TestFlight for the same commit and version, and publishes no OTA", { timeout: RUN_LIMIT_MS }, async () => {
    const result = await train([main]);
    expect(result.code).toBe(0);
    expect(result.asked).toEqual([
      ...gates(main),
      `release.sh build --platform android ${main}`,
      `release.sh build ${main}`,
    ]);
    expect(result.asked.some((line) => line.startsWith("release.sh update"))).toBe(false);
    const name = `Studium-Autopilot-1.0.5-${main.slice(0, 10)}.appx`;
    expect(result.shipped).toEqual([name]);
    expect(result.ledger.map((e) => e.channel)).toEqual(["windows-store", "android-binary", "ios-binary"]);
    expect(result.stdout).toContain("TestFlight: install and test 1.0.5 (build 16)");
    expect(result.stdout).toContain(`Afterwards: scripts/release.sh record windows-store ${name}`);
    expect(result.stdout).toContain("Afterwards: scripts/release.sh record apk 6 <its URL>");
  });

  it("reuses already-built iOS and Android binaries for the same commit and builds only the missing Windows package", { timeout: RUN_LIMIT_MS }, async () => {
    const before = () => {
      mkdirSync(join(src, "artifacts/android"), { recursive: true });
      writeFileSync(join(src, "artifacts/android", `studium-autopilot-6-${main.slice(0, 8)}.apk`), "apk");
      appendEntry(join(src, "artifacts/builds"), { channel: "ios-binary", runtime: "7", build: "16", version: "1.0.5", commit: main });
      appendEntry(join(src, "artifacts/builds"), { channel: "android-binary", runtime: "a3", versionCode: "6", version: "1.0.5", commit: main });
    };
    const result = await train([main], { ios: "the build's", android: "the build's", env: { before } });
    expect(result.code).toBe(0);
    expect(result.asked).toEqual([
      `gh run list --commit ${main} --workflow checks.yml --json status,conclusion,url --limit 20`,
      "testflight-check audience",
      `release.sh fingerprint ${main}`,
      "npm ci --no-audit --no-fund --loglevel=error",
      "npm run dist:store",
    ]);
    expect(result.shipped).toEqual([`Studium-Autopilot-1.0.5-${main.slice(0, 10)}.appx`]);
    expect(result.stdout).toContain("iOS binary already built");
    expect(result.stdout).toContain("Android binary already built");
  });

  const refusedBeforeBuild = (result, message) => {
    expect(result.code).toBe(1);
    expect(result.stderr).toContain(message);
    expect(result.asked.filter((line) => /^(release\.sh build|release\.sh update|npm)/.test(line))).toEqual([]);
    expect(result.shipped).toEqual([]);
  };

  it("refuses commits off origin/main, ungreen Checks, bad TestFlight audience, approved ASC version, or changed native code", { timeout: RUN_LIMIT_MS }, async () => {
    refusedBeforeBuild(await train(["--dry-run", side]), "isn't on origin/main");
    refusedBeforeBuild(await train(["--dry-run", main], { runs: [{ status: "completed", conclusion: "failure", url: "u" }] }), "Checks failed on");
    refusedBeforeBuild(await train(["--dry-run", main], { env: { vars: { FAKE_AUDIENCE_FAIL: "TestFlight has external group" } } }), "external group");
    refusedBeforeBuild(await train(["--dry-run", main], { env: { vars: { FAKE_VERSION_FAIL: "version 1.0.5 isn't higher" } } }), "isn't higher");
    refusedBeforeBuild(await train([main], { ios: "the build's is zzz: native code changed" }), "raise RUNTIME_VERSION");
  });

  it("stops before Android or EAS if Windows Store build fails, and stops before EAS if Android build fails", { timeout: RUN_LIMIT_MS }, async () => {
    const winFail = await train([main], { env: { vars: { FAKE_STORE_FAILS: "1" } } });
    expect(winFail.code).toBe(1);
    expect(winFail.asked.some((line) => line.startsWith("release.sh build"))).toBe(false);
    expect(winFail.shipped).toEqual([]);

    const androidFail = await train([main], { env: { vars: { FAKE_FAIL: `build --platform android ${main}` } } });
    expect(androidFail.code).toBe(1);
    expect(androidFail.asked.some((line) => line === `release.sh build ${main}`)).toBe(false);
  });

  it("refuses unknown options and missing commit", { timeout: RUN_LIMIT_MS }, async () => {
    expect((await train(["--dryrun", main])).stderr).toBe("train has no option --dryrun\n");
    expect((await train([])).stderr).toBe("usage: scripts/release.sh train [--dry-run] <commit>\n");
  });
});
