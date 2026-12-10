// The fix guard puts the working tree back however a run ends (fix-guard-tree.mjs): a signal, a hard kill, a crash. A run that
// ended with the fix still reverted would leave the caller's checkout broken without a word.
import { spawn, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { backupPath, strayLinks } from "./fix-guard-tree.mjs";
import { check, commit, remove, repo, state } from "./fix-guard-testing.mjs";

const SLOW = 180_000;
const FIXED = "export const price = (n) => Math.max(0, n) * 2;\n";
const REVERTED = "export const price = (n) => n * 2;\n";

// The guard with a stand-in for Vitest: it passes with the fix, then reports whether the fix is reverted and raises the signal,
// as Ctrl-C (SIGINT) or a kill (SIGTERM) would, or hangs until the test kills it. A signal sent with kill() on Windows ends a
// process at once, without its handlers; a real signal is sent below where the platform has them. FG_EDIT: another thread
// edits the fix file meanwhile, then the test fails; FG_WAIT: the test fails once that file exists. The run's last line and
// exit code are the guard's.
const STAND_IN = `
import { appendFileSync, existsSync, readFileSync } from "node:fs";
import { checkFixGuard } from ${JSON.stringify(pathToFileURL(fileURLToPath(new URL("./check-fix-guard.mjs", import.meta.url))).href)};
const outcome = (fails) => ({ ok: true, files: new Map([["guarded/price.test.mjs", fails
  ? { passed: 0, failed: [{ name: "never goes below zero", message: "AssertionError: expected -2 to be 0" }], error: null }
  : { passed: 1, failed: [], error: null }]]) });
let edited = false;
const { code, line } = await checkFixGuard({ root: process.cwd(), commit: "HEAD", log: () => {}, runTests: async ({ reverted }) => {
  if (!reverted) return outcome(false);
  console.log(readFileSync("guarded/price.mjs", "utf8").includes("Math.max") ? "fixed" : "reverted");
  const { FG_SIGNAL, FG_EDIT, FG_WAIT } = process.env;
  if (FG_SIGNAL) process.emit(FG_SIGNAL, FG_SIGNAL);
  if (FG_EDIT && !edited) {
    edited = true;
    appendFileSync("guarded/price.mjs", FG_EDIT);
  }
  if (FG_WAIT) while (!existsSync(FG_WAIT)) await new Promise((resolve) => setTimeout(resolve, 20));
  if (FG_EDIT || FG_WAIT) return outcome(true);
  setInterval(() => {}, 1000);
  return new Promise(() => {});
} });
console.log(line);
process.exit(code);
`;

const standIn = (dir, env = {}) => ({ args: ["--input-type=module", "-e", STAND_IN], options: { cwd: dir, env: { ...process.env, ...env } } });

async function until(condition, ms = 60_000) {
  const end = Date.now() + ms;
  while (!condition()) {
    if (Date.now() > end) throw new Error("timed out");
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
}

/** A file's text, or null while it doesn't exist. */
function readIfThere(path) {
  try {
    return readFileSync(path, "utf8");
  } catch (error) {
    if (error.code === "ENOENT") return null;
    throw error;
  }
}

describe("putting the tree back", () => {
  let dir;

  beforeAll(() => {
    dir = repo({
      "guarded/price.mjs": REVERTED,
      "gone/legacy.mjs": "export const legacy = true;\n",
      "slow/value.mjs": "export const value = 1;\n",
    });
    rmSync(join(dir, "gone"), { recursive: true });
    commit(dir, "price never below zero, and a fix whose test waits while it is reverted", {
      "guarded/price.mjs": FIXED,
      "guarded/price.test.mjs": 'import { price } from "./price.mjs";\nit("never goes below zero", () => expect(price(-1)).toBe(0));\n',
      "guarded/new/rate.mjs": "export const rate = 2;\n",
      "slow/value.mjs": "export const value = 2;\n",
      "slow/value.test.mjs": 'import { value } from "./value.mjs";\nit("waits", async () => { if (value !== 2) await new Promise((r) => setTimeout(r, 60_000)); expect(value).toBe(2); }, 120_000);\n',
    });
  }, SLOW);

  afterAll(() => remove(dir));

  for (const [signal, code] of [["SIGINT", 130], ["SIGTERM", 143]]) {
    it(`puts every file back on ${signal}, the folders of files the fix added or deleted too, and exits ${code}`, () => {
      const before = state(dir);
      const { args, options } = standIn(dir, { FG_SIGNAL: signal });
      const run = spawnSync(process.execPath, args, { ...options, encoding: "utf8" });
      expect(run.stdout.trim()).toBe("reverted");
      expect(run.status).toBe(code);
      expect(state(dir)).toEqual(before);
      expect(existsSync(join(dir, "guarded/new"))).toBe(true);
      expect(existsSync(join(dir, "gone"))).toBe(false);
    }, SLOW);
  }

  it("after a hard kill, the next run puts the tree back from the backup before anything else", async () => {
    const before = state(dir);
    const { args, options } = standIn(dir);
    const child = spawn(process.execPath, args, options);
    let out = "";
    child.stdout.on("data", (chunk) => (out += chunk));
    const exited = new Promise((resolve) => child.on("exit", resolve));
    await until(() => out.includes("reverted"));
    child.kill("SIGKILL");
    await exited;
    expect(readFileSync(join(dir, "guarded/price.mjs"), "utf8")).toBe(REVERTED);
    expect(existsSync(join(dir, "guarded/new"))).toBe(false);
    expect(readFileSync(join(dir, "gone/legacy.mjs"), "utf8")).toBe("export const legacy = true;\n");
    expect(existsSync(backupPath(dir))).toBe(true);
    const result = check(dir);
    expect(result.out).toMatch(/Put back as before that run: gone\/legacy\.mjs, guarded\/new\/rate\.mjs, guarded\/price\.mjs, slow\/value\.mjs\n/);
    expect(result.last).toBe("put back the files of an interrupted run; the tree is as before it: run the check again");
    expect(result.code).toBe(2);
    expect(state(dir)).toEqual(before);
  }, SLOW);

  it("keeps a file changed after a hard kill, and the backup with it", async () => {
    const { args, options } = standIn(dir);
    const child = spawn(process.execPath, args, options);
    let out = "";
    child.stdout.on("data", (chunk) => (out += chunk));
    const exited = new Promise((resolve) => child.on("exit", resolve));
    await until(() => out.includes("reverted"));
    child.kill("SIGKILL");
    await exited;
    writeFileSync(join(dir, "guarded/price.mjs"), "// the caller's own edit\n");
    const result = check(dir);
    expect(result.out).toMatch(/Changed since that run, so left as they are: guarded\/price\.mjs;/);
    expect(result.code).toBe(2);
    expect(readFileSync(join(dir, "guarded/price.mjs"), "utf8")).toBe("// the caller's own edit\n");
    expect(readFileSync(join(dir, "slow/value.mjs"), "utf8")).toBe("export const value = 2;\n");
    expect(existsSync(backupPath(dir))).toBe(true);
    writeFileSync(join(dir, "guarded/price.mjs"), FIXED);
    expect(check(dir).last).toBe("put back the files of an interrupted run; the tree is as before it: run the check again");
    expect(state(dir).backup).toBe(false);
  }, SLOW);

  it("leaves a fix file someone edited during the run as it is, with the backup, and says so", () => {
    const before = state(dir);
    const edit = "// another thread's edit\n";
    const { args, options } = standIn(dir, { FG_EDIT: edit });
    const run = spawnSync(process.execPath, args, { ...options, encoding: "utf8" });
    expect(run.stdout.trim().split("\n").at(-1)).toMatch(
      /^changed during the run without the fix, so left as they are \(they may lack the fix\): guarded\/price\.mjs; their content from before the run is in .*fix-guard-backup\.json: compare, then delete it$/,
    );
    expect(run.status).toBe(2);
    expect(readFileSync(join(dir, "guarded/price.mjs"), "utf8")).toBe(REVERTED + edit);
    expect(readFileSync(join(dir, "slow/value.mjs"), "utf8")).toBe("export const value = 2;\n");
    expect(existsSync(join(dir, "guarded/new/rate.mjs"))).toBe(true);
    expect(existsSync(backupPath(dir))).toBe(true);
    const next = check(dir);
    expect(next.out).toMatch(/Changed since that run, so left as they are: guarded\/price\.mjs;/);
    expect(next.code).toBe(2);
    expect(readFileSync(join(dir, "guarded/price.mjs"), "utf8")).toBe(REVERTED + edit);
    writeFileSync(join(dir, "guarded/price.mjs"), FIXED);
    rmSync(backupPath(dir));
    expect(state(dir)).toEqual(before);
  }, SLOW);

  it("refuses to start while another check runs here, and leaves that check's revert and verdict alone", async () => {
    const before = state(dir);
    const go = join(dir, ".git", "fix-guard-go");
    const { args, options } = standIn(dir, { FG_WAIT: go });
    const child = spawn(process.execPath, args, options);
    let out = "";
    child.stdout.on("data", (chunk) => (out += chunk));
    const closed = new Promise((resolve) => child.on("close", resolve));
    try {
      await until(() => out.includes("reverted"));
      const second = check(dir);
      expect(second.last).toContain(`another check is running here (pid ${child.pid}) with its fix reverted: `);
      expect(second.code).toBe(2);
      expect(readFileSync(join(dir, "guarded/price.mjs"), "utf8")).toBe(REVERTED);
      writeFileSync(go, "");
      expect(await closed).toBe(0);
      expect(out.trim().split("\n").at(-1)).toBe("guarded: 1 test fails without the fix (guarded/price.test.mjs)");
    } finally {
      child.kill();
      rmSync(go, { force: true });
    }
    expect(state(dir)).toEqual(before);
  }, SLOW);

  it.skipIf(process.platform === "win32")("on a real SIGINT during Vitest's run, stops Vitest and puts the tree back", async () => {
    const before = state(dir);
    const child = spawn(process.execPath, [fileURLToPath(new URL("./check-fix-guard.mjs", import.meta.url))], { cwd: dir });
    const exited = new Promise((resolve) => child.on("exit", (code) => resolve(code)));
    // The revert (`git apply -R`) replaces the file, so for a moment it isn't there: that is "not yet", not a failure.
    await until(() => readIfThere(join(dir, "slow/value.mjs")) === "export const value = 1;\n");
    child.kill("SIGINT");
    expect(await exited).toBe(130);
    expect(state(dir)).toEqual(before);
  }, SLOW);
});

describe("strayLinks", () => {
  it("names a workspace package that node_modules would load from outside this checkout's copy", () => {
    const dir = realpathSync.native(mkdtempSync(join(tmpdir(), "fix-guard-links-")));
    try {
      writeFileSync(join(dir, "package.json"), JSON.stringify({ workspaces: ["packages/*", "apps/*"] }));
      for (const [path, name] of [["packages/core", "@x/core"], ["apps/app", "@x/app"], ["node_modules/@x/core", "@x/core"]]) {
        mkdirSync(join(dir, path), { recursive: true });
        writeFileSync(join(dir, path, "package.json"), JSON.stringify({ name }));
      }
      expect(strayLinks(dir)).toEqual([`@x/core (from the root) loads ${join(dir, "node_modules/@x/core")}, not this checkout's packages/core`]);
    } finally {
      remove(dir);
    }
  });

  it("finds none in this checkout", () => {
    expect(strayLinks(fileURLToPath(new URL("..", import.meta.url)))).toEqual([]);
  });
});
