// Runs Vitest for check-fix-guard.mjs and reads each test file's outcome from its JSON report.
//
// Vitest is this checkout's own (resolved from this file), started from the checkout's real path: through a junction or
// symlink (Git Bash's /tmp is one) `vitest related` matches no module and silently finds no tests.
import { spawn, spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join, relative, sep } from "node:path";

const VITEST = join(dirname(createRequire(import.meta.url).resolve("vitest/package.json")), "vitest.mjs");

/** Windows starts no process with a command line over 32 767 characters; longer file lists run in parts. */
const MAX_ARGS_LENGTH = 24_000;

/** The outcome of each test file in a Vitest JSON report, keyed by its path relative to `root` with forward slashes. */
export function readReport(report, root) {
  const files = new Map();
  for (const result of report.testResults) {
    const tests = result.assertionResults ?? [];
    const failed = tests.filter((test) => test.status === "failed").map((test) => ({ name: test.fullName, message: (test.failureMessages ?? []).join("\n") }));
    const error = result.status === "failed" && failed.length === 0 ? result.message || "failed without a failing test" : null;
    files.set(relative(root, result.name).split(sep).join("/"), { passed: tests.filter((test) => test.status === "passed").length, failed, error });
  }
  return files;
}

/** File lists whose joined length stays under the limit, in order. */
export function parts(files, limit = MAX_ARGS_LENGTH) {
  const out = [];
  let current = [];
  let length = 0;
  for (const file of files) {
    if (current.length > 0 && length + file.length + 1 > limit) {
      out.push(current);
      current = [];
      length = 0;
    }
    current.push(file);
    length += file.length + 1;
  }
  if (current.length > 0) out.push(current);
  return out;
}

/** Ends a Vitest run with its workers; it was started as a process group of its own outside Windows. */
function stop(child) {
  if (child.exitCode !== null || child.signalCode !== null || child.pid === undefined) return;
  if (process.platform === "win32") spawnSync("taskkill", ["/pid", String(child.pid), "/T", "/F"], { stdio: "ignore" });
  else {
    try {
      process.kill(-child.pid, "SIGTERM");
    } catch {
      // already gone
    }
  }
}

function vitest(root, args, signal) {
  // A run started from inside a Vitest test (this script's own tests) would otherwise take over that test's worker settings.
  const env = Object.fromEntries(Object.entries(process.env).filter(([key]) => !key.startsWith("VITEST")));
  return new Promise((resolve) => {
    const child = spawn(process.execPath, [VITEST, ...args], { cwd: root, env, stdio: ["ignore", "pipe", "pipe"], detached: process.platform !== "win32" });
    let output = "";
    const keep = (chunk) => {
      output = (output + chunk).slice(-20_000);
    };
    child.stdout.on("data", keep);
    child.stderr.on("data", keep);
    const onAbort = () => stop(child);
    signal?.addEventListener("abort", onAbort, { once: true });
    child.on("close", (code) => {
      signal?.removeEventListener("abort", onAbort);
      resolve({ code, output });
    });
  });
}

/**
 * Runs Vitest in `root`: `related` (absolute paths) runs the test files that import any of them, the test files among them
 * included; `files` (relative paths) runs exactly those. Resolves to each file's outcome, or to why there is none.
 *
 * `reverted`: the tree lacks the fix, so the run keeps its transforms in a cache of its own and records no results. Vitest's
 * transform cache is keyed by a file's content only: a test whose import the revert removed was cached with that import
 * unresolved, and every later `vitest related` in the checkout counted the test as affected.
 */
export function vitestRunner(root) {
  return async ({ related, files, reverted = false, signal }) => {
    const runs = related ? [["related", "--run", ...related]] : parts(files).map((part) => ["run", ...part]);
    const outcomes = new Map();
    for (const args of runs) {
      const dir = mkdtempSync(join(tmpdir(), "fix-guard-"));
      const out = join(dir, "report.json");
      const caches = reverted ? ["--no-cache", `--fsModuleCachePath=${join(dir, "modules")}`] : [];
      try {
        const { code, output } = await vitest(root, [...args, ...caches, "--passWithNoTests", "--reporter=json", `--outputFile=${out}`], signal);
        let report;
        try {
          report = JSON.parse(readFileSync(out, "utf8"));
        } catch {
          return { ok: false, reason: `vitest ended (exit ${code}) without a report; its last output:\n${output.slice(-4_000)}` };
        }
        const read = readReport(report, root);
        // An error outside every test (an unhandled rejection after one ended) fails the run but no file in the report.
        if (code !== 0 && [...read.values()].every(({ failed, error }) => failed.length === 0 && error === null)) {
          return { ok: false, reason: `vitest exited ${code} though no test failed; its last output:\n${output.slice(-4_000)}` };
        }
        for (const [file, outcome] of read) outcomes.set(file, outcome);
      } finally {
        rmSync(dir, { recursive: true, force: true });
      }
    }
    return { ok: true, files: outcomes };
  };
}
