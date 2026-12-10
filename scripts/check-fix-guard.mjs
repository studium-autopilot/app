#!/usr/bin/env node
// Proves that a commit's fix has a guard: a test that fails when the fix is deleted (AGENTS.md rule 9, a regression test per
// bug fix). Fixes went back for another review round only because deleting the fix line kept the whole suite green; this makes
// that check one command for the author and the reviewer.
//
//   node scripts/check-fix-guard.mjs [--own-tests] [<commit>]        (default HEAD; from anywhere in the checkout)
//
// 1. The commit's changed files split (`classify`) into the test side, kept as they are (test files, test folders such as
//    fixtures/ and testing/, test helpers such as testing.ts and fake*.ts), docs, kept (markdown, docs/, .claude/: a docs check
//    must not stand in for a guard of the code), tooling, kept (package.json, the lock, tsconfig, Vitest and ESLint configs,
//    workflows: reverting them changes how tests run, not what the fix does) and the fix: everything else, code, scripts and
//    data such as catalogs. A data file no test reads changes no result, so counting it as fix costs nothing.
// 2. The tests: the commit's own test files plus every test file that imports a file the commit changed (`vitest related`,
//    Vite's module graph across all projects, so a fix in packages/core finds the app's tests too). A test that reads a fix
//    file with readFileSync is found only when the commit changed that test. `--own-tests` runs only the commit's test files:
//    faster, but a guard elsewhere in the suite is then missed.
// 3. They run with the fix first: a failure there is BROKEN (exit 2), which proves nothing.
// 4. The fix's hunks are reverted in the working tree, the same test files run again, and the tree is put back byte for byte
//    however the run ends (fix-guard-tree.mjs). Meanwhile the checkout lacks the fix: run nothing else in it (tests, Metro, a
//    build, another thread's commit); a worktree of your own is the safe place.
// 5. A test counts only when its failure holds: each file with a failure runs again without the fix and once more with it back,
//    and a test that doesn't fail again, or fails with the fix too, is flaky (a timeout on a loaded machine), not a guard.
// Last line: `guarded: <n> tests fail without the fix (<files>)` exit 0, `UNGUARDED: suite green without the fix` exit 1, else
// exit 2 with the reason: usage; a merge, root or unknown commit, or one outside HEAD's history; no code in the commit; no unit
// test covering it; uncommitted changes in a fix file; a fix that no longer reverts cleanly; node_modules links that lead out
// of this checkout; another check running in it; Vitest ending without a report or failing without a failing test; `BROKEN`;
// `FLAKY` (no failure held); a fix file changed during the run (left as it is, with the backup); `UNPROVEN`: every failure
// only shows a file or export the fix added is gone (the tests import it), which holds for any commit adding code and doesn't
// show the tests check the fix's own lines: delete the fix line by hand and run its tests. A signal ends it with 128 + the
// signal's number, the tree put back.
//
// Not HEAD: the commit's own hunks are reverted against the current tree, and the current tree's tests run (they may have
// changed since). When later commits changed the same lines, git can't revert them and the check stops (exit 2): check the
// commit out in a worktree of its own (`git worktree add --detach <dir> <commit>`, `npm ci` there) and run it there.
import { execFileSync } from "node:child_process";
import { existsSync, realpathSync } from "node:fs";
import { constants } from "node:os";
import { join, sep } from "node:path";
import { pathToFileURL } from "node:url";
import { backupPath, recoverInterrupted, revertProblem, strayLinks, withoutFix } from "./fix-guard-tree.mjs";
import { vitestRunner } from "./fix-guard-vitest.mjs";

const RUNNABLE_TEST = /\.(test|spec)\.[cm]?[jt]sx?$/;
const TEST_SIDE = [
  /\.(test|spec|bench|e2e)\.[cm]?[jt]sx?$/,
  /(^|\/)(__tests__|__snapshots__|__fixtures__|fixtures|testing|e2e|golden)\//,
  /(^|\/)(testing\w*|testFixtures|fake[A-Z]\w*)\.[cm]?[jt]sx?$/,
  /\.snap$/,
];
const TOOLING = /(^|\/)(package\.json|package-lock\.json|tsconfig[\w.-]*\.json|(vitest|vite|eslint)\.config\.[cm]?[jt]s|\.gitignore|\.gitattributes|\.npmrc)$|^\.github\//;
const DOCS = /\.mdx?$|^docs\/|^\.claude\//i;

/** Which side of the check a changed path is on: "test" and "docs" and "tooling" stay as the commit left them, "fix" is reverted. */
export function classify(path) {
  if (TEST_SIDE.some((pattern) => pattern.test(path))) return "test";
  if (TOOLING.test(path)) return "tooling";
  if (DOCS.test(path)) return "docs";
  return "fix";
}

const MISSING = /ENOENT|Cannot find module|Failed to (load|resolve)|does not provide an export named|is not exported|is not a function|is not defined/;

/** An error's first line in a failure message (`TypeError: …`, `AssertionError: …`); the stack and diff lines are not. */
const HEADER = /^\s*(?:[A-Za-z]*Error|Error)(?:\s*\[[^\]]*\])?:/;

/**
 * Whether every failure only shows that a file or export the fix added is gone (a file that no longer loads, a missing module,
 * export or source file): the tests import or read the fix, which doesn't show they check what it does. A test's message holds
 * all its failure messages one after another, so every error in it is read, not only the first line: an AssertionError after
 * an ENOENT is a check of behaviour.
 */
export const onlyMissing = (found) =>
  found.every(({ name, message }) => {
    if (name === "(the file)") return true;
    const lines = message.split("\n");
    const headers = lines.filter((line) => HEADER.test(line));
    return (headers.length > 0 ? headers : [lines[0]]).every((line) => MISSING.test(line));
  });

/** Every failing test among `files`' outcomes; a file that failed without a failing test (it didn't load) counts once. */
export function failures(outcomes, files) {
  return files.flatMap((file) => {
    const outcome = outcomes.get(file);
    if (!outcome) return [];
    const failed = outcome.failed.map(({ name, message }) => ({ file, name, message }));
    return outcome.error ? [...failed, { file, name: "(the file)", message: outcome.error }] : failed;
  });
}

const git = (root, args) => execFileSync("git", args, { cwd: root, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], maxBuffer: 1 << 28 });
const tryGit = (root, args) => {
  try {
    return git(root, args).trim();
  } catch {
    return null;
  }
};
const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
const firstLine = (text) => (text.split("\n").find((line) => line.trim() !== "") ?? "").trim();
const list = (paths) => (paths.length > 0 ? paths.join(", ") : "none");
const filesOf = (found) => [...new Set(found.map(({ file }) => file))];
const key = ({ file, name }) => `${file} › ${name}`;

function show(log, found, limit = 10) {
  for (const { file, name, message } of found.slice(0, limit)) log(`  ${file} › ${name}: ${firstLine(message).slice(0, 200)}`);
  if (found.length > limit) log(`  … and ${found.length - limit} more`);
}

const busy = (root, pid) => ({
  code: 2,
  line: `another check is running here (pid ${pid}) with its fix reverted: wait for it to end, or check in a worktree of your own; if pid ${pid} is no check, set "pid" to null in ${backupPath(root)} and run again to put its files back`,
});

/** Says what an earlier run left and put back; null when there was none. */
function recovery(root, log) {
  const recovered = recoverInterrupted(root);
  if (!recovered) return null;
  if (recovered.running) return busy(root, recovered.running);
  log(`A run on ${recovered.commit.slice(0, 8)} (started ${recovered.startedAt}) ended without putting all its files back.`);
  if (recovered.restored.length > 0) log(`Put back as before that run: ${list(recovered.restored)}`);
  if (recovered.kept.length > 0) {
    log(`Changed since that run, so left as they are: ${list(recovered.kept)}; their content from before it is in ${recovered.backup}`);
    return { code: 2, line: `an earlier run left files it couldn't put back safely; compare them with ${recovered.backup}, then delete it` };
  }
  return { code: 2, line: "put back the files of an interrupted run; the tree is as before it: run the check again" };
}

/** The commit and what it changed, or the reason it can't be checked. */
function commitParts(root, commit) {
  const sha = tryGit(root, ["rev-parse", "--verify", "--quiet", `${commit}^{commit}`]);
  if (!sha) return { problem: `not a commit: ${commit}` };
  const title = git(root, ["log", "-1", "--format=%h %s", sha]).trim();
  const parents = git(root, ["rev-list", "--parents", "-n", "1", sha]).trim().split(" ").slice(1);
  if (parents.length === 0) return { problem: `${title}: the first commit, nothing to compare it with` };
  if (parents.length > 1) return { problem: `${title}: a merge; run the check on the commit that holds the fix` };
  if (tryGit(root, ["merge-base", "--is-ancestor", sha, "HEAD"]) === null) return { problem: `${title}: not in HEAD's history; check it out first` };
  const changed = git(root, ["diff", "--name-only", "--no-renames", "-z", parents[0], sha]).split("\0").filter(Boolean);
  return { sha, parent: parents[0], title, changed };
}

/** The checks before anything runs: the fix's files are clean, the links stay in this checkout, the fix reverts cleanly. */
function revertBlocker(root, fix, patch, title) {
  const dirty = git(root, ["--literal-pathspecs", "status", "--porcelain", "--no-renames", "--untracked-files=all", "-z", "--", ...fix])
    .split("\0")
    .filter(Boolean)
    .map((entry) => entry.slice(3));
  if (dirty.length > 0) return `uncommitted changes in the fix's files, which the check reverts: ${list(dirty)}; commit or set them aside first`;
  const stray = strayLinks(root);
  if (stray.length > 0) {
    const more = stray.length > 1 ? ` (and ${plural(stray.length - 1, "package", "packages")} more)` : "";
    return `the tests here would load workspace packages from elsewhere, not the reverted source: ${stray[0]}${more}; run npm ci in this checkout`;
  }
  if (patch.trim() === "") return `${title}: the fix's files have no change to revert`;
  const problem = revertProblem(root, patch);
  if (problem) return `the fix no longer reverts cleanly against this tree (later commits changed the same lines): ${firstLine(problem)}; check the commit out in a worktree of its own and run there`;
  return null;
}

/**
 * Runs the check on `commit` in the checkout at `root` (its real path). `runTests({ related | files, reverted, signal })` runs
 * test files and resolves to `{ ok: true, files: Map<path, { passed, failed, error }> }` or `{ ok: false, reason }`; Vitest's
 * by default. Resolves to the exit code and the last line.
 */
export async function checkFixGuard({ root, commit = "HEAD", ownTests = false, runTests = vitestRunner(root), log = console.log }) {
  const recovered = recovery(root, log);
  if (recovered) return recovered;
  const parts = commitParts(root, commit);
  if (parts.problem) return { code: 2, line: parts.problem };
  const { sha, parent, title, changed } = parts;
  const side = (kind) => changed.filter((path) => classify(path) === kind);
  const fix = side("fix");
  const testSide = side("test");
  log(`commit ${title}`);
  log(`fix, reverted: ${list(fix)}`);
  log(`test side, kept: ${list(testSide)}`);
  const kept = [...side("docs"), ...side("tooling")];
  if (kept.length > 0) log(`docs and tooling, kept: ${list(kept)}`);
  if (fix.length === 0) return { code: 2, line: `${title}: no code changed, only tests, docs or tooling; there is no fix to guard` };

  const patch = git(root, ["--literal-pathspecs", "diff", "--binary", "--full-index", "--no-renames", "--no-color", "--no-ext-diff", "--no-textconv",
    "--no-relative", "--src-prefix=a/", "--dst-prefix=b/", parent, sha, "--", ...fix]);
  const blocker = revertBlocker(root, fix, patch, title);
  if (blocker) return { code: 2, line: blocker };

  const present = (path) => existsSync(join(root, path));
  const own = testSide.filter((path) => RUNNABLE_TEST.test(path) && present(path));
  const gone = testSide.filter((path) => RUNNABLE_TEST.test(path) && !present(path));
  if (gone.length > 0) log(`the commit's test files deleted since: ${list(gone)}`);
  if (ownTests && own.length === 0) return { code: 2, line: `${title}: no test file of the commit is left to run (--own-tests)` };
  const [gitDir, commonDir] = git(root, ["rev-parse", "--path-format=absolute", "--git-dir", "--git-common-dir"]).trim().split("\n");
  if (gitDir === commonDir) log("careful: this is the main checkout; while the check runs, the fix is missing for everyone working here");

  const controller = new AbortController();
  const stopOn = (signal) => {
    controller.abort();
    process.exit(128 + constants.signals[signal]);
  };
  const SIGNALS = ["SIGINT", "SIGTERM", "SIGHUP", ...(process.platform === "win32" ? ["SIGBREAK"] : [])];
  for (const name of SIGNALS) process.on(name, stopOn);
  try {
    return await guard({ root, sha, fix, patch, own, testSide, ownTests, runTests, log, signal: controller.signal });
  } finally {
    for (const name of SIGNALS) process.off(name, stopOn);
  }
}

async function guard({ root, sha, fix, patch, own, testSide, ownTests, runTests, log, signal }) {
  const absolute = (path) => join(root, path).split(sep).join("/");
  const related = [...fix, ...testSide].filter((path) => existsSync(join(root, path))).map(absolute);
  log(ownTests ? `with the fix: running the commit's ${plural(own.length, "test file", "test files")}…` : "with the fix: running the commit's test files and every test file that imports a changed file…");
  const withFix = await runTests(ownTests ? { files: own, signal } : { related, signal });
  if (!withFix.ok) return { code: 2, line: withFix.reason };
  const files = [...withFix.files.keys()].sort();
  const unrun = own.filter((path) => !withFix.files.has(path));
  if (unrun.length > 0) log(`test files of the commit that no Vitest project runs: ${list(unrun)}`);
  if (files.length === 0) {
    return { code: 2, line: "no unit test covers this change: no test file in the commit and none imports it; prove it with the web harness (node scripts/web-shot.mjs) or on the Mac (scripts/README.md)" };
  }
  const broken = failures(withFix.files, files);
  if (broken.length > 0) {
    show(log, broken);
    return { code: 2, line: `BROKEN: ${plural(broken.length, "test fails", "tests fail")} with the fix` };
  }
  const passed = files.reduce((sum, file) => sum + withFix.files.get(file).passed, 0);
  log(`with the fix: ${plural(files.length, "test file", "test files")}, ${plural(passed, "test passes", "tests pass")}`);

  log(`without the fix: running the same ${plural(files.length, "test file", "test files")}…`);
  const without = await withoutFix(root, { patch, paths: fix, commit: sha }, async () => {
    const first = await runTests({ files, reverted: true, signal });
    const found = first.ok ? failures(first.files, files) : [];
    if (found.length === 0) return { first };
    show(log, found);
    log(`without the fix: running the ${plural(filesOf(found).length, "file", "files")} with failures again…`);
    return { first, again: await runTests({ files: filesOf(found), reverted: true, signal }) };
  });
  if (without.running) return busy(root, without.running);
  if (without.kept.length > 0) {
    return { code: 2, line: `changed during the run without the fix, so left as they are (they may lack the fix): ${list(without.kept)}; their content from before the run is in ${without.backup}: compare, then delete it` };
  }
  const { first, again } = without.value;
  if (!first.ok) return { code: 2, line: first.reason };
  const unreported = files.filter((file) => !first.files.has(file));
  if (unreported.length > 0) return { code: 2, line: `Vitest reported nothing for ${list(unreported)} without the fix` };
  const found = failures(first.files, files);
  if (found.length === 0) return { code: 1, line: "UNGUARDED: suite green without the fix" };
  if (!again.ok) return { code: 2, line: again.reason };
  const failed = filesOf(found);
  log(`with the fix back: running the ${plural(failed.length, "file", "files")} with failures again…`);
  const back = await runTests({ files: failed, signal });
  if (!back.ok) return { code: 2, line: back.reason };
  const failing = (outcomes) => new Set(failures(outcomes, failed).map(key));
  const failedAgain = failing(again.files);
  const failedBack = failing(back.files);
  const held = found.filter((one) => failedAgain.has(key(one)) && back.files.has(one.file) && !failedBack.has(key(one)));
  if (held.length < found.length) {
    log("flaky, so not counted (didn't fail again without the fix, or failed with it back too):");
    show(log, found.filter((one) => !held.includes(one)));
  }
  if (held.length === 0) return { code: 2, line: `FLAKY: no failure without the fix held on a rerun (${list(failed)}); nothing is proven` };
  const guarding = filesOf(held).join(", ");
  if (onlyMissing(held)) {
    return { code: 2, line: `UNPROVEN: every test fails without the fix only because a file or export the fix added is gone (${guarding}); delete the fix line by hand and run its tests` };
  }
  return { code: 0, line: `guarded: ${plural(held.length, "test fails", "tests fail")} without the fix (${guarding})` };
}

function main(argv) {
  const args = argv.filter((arg) => arg !== "--own-tests");
  if (args.length > 1 || args.some((arg) => arg.startsWith("-"))) {
    console.error("usage: node scripts/check-fix-guard.mjs [--own-tests] [<commit>]");
    process.exit(2);
  }
  const top = tryGit(process.cwd(), ["rev-parse", "--show-toplevel"]);
  if (!top) {
    console.log("not in a git checkout");
    process.exit(2);
  }
  const crash = (error) => {
    console.error(error);
    console.log(`crashed: ${error?.message ?? error}`);
    process.exit(2);
  };
  process.on("uncaughtException", crash);
  process.on("unhandledRejection", crash);
  checkFixGuard({ root: realpathSync.native(top), commit: args[0] ?? "HEAD", ownTests: args.length !== argv.length }).then(({ code, line }) => {
    console.log(line);
    process.exit(code);
  }, crash);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main(process.argv.slice(2));
