// check-fix-guard.mjs end to end on a throwaway repo, with this checkout's Vitest. Fixes went back for another review round
// only because deleting the fix kept the suite green (status bar, 18.11.: "150 files, 1,159 tests pass"); the script must say
// guarded only when a test fails without the fix, and leave the tree exactly as it found it.
import { readFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { classify, failures, onlyMissing } from "./check-fix-guard.mjs";
import { check, commit, git, remove, repo, state, write } from "./fix-guard-testing.mjs";
import { parts, readReport, vitestRunner } from "./fix-guard-vitest.mjs";

const SLOW = 180_000;
const PRICES = (line) => ["// Prices in cents.", line, "export const fee = 1;", "export const fees = [1, 2];", 'export const currency = "EUR";',
  "export const round = (n) => Math.round(n);", "export const min = 0;", ""].join("\n");
// A test that fails every second run whatever the code does, as a timeout on a loaded machine does; it counts its runs in
// .git, outside the tree the checks compare.
const FLAKY_TEST = `import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { answer } from "./answer.mjs";
const RUNS = new URL("../.git/busy-runs", import.meta.url);
it("answers in time", () => {
  const runs = existsSync(RUNS) ? Number(readFileSync(RUNS, "utf8")) : 0;
  writeFileSync(RUNS, String(runs + 1));
  if (runs % 2 === 1) throw new Error("Test timed out in 30000ms.");
  expect(typeof answer()).toBe("string");
});
`;

describe("check-fix-guard on a throwaway repo", () => {
  let dir;
  const sha = {};

  beforeAll(() => {
    dir = repo({
      "guarded/price.mjs": PRICES("export const price = (n) => n * 2;"),
      "unguarded/label.mjs": "export const label = (s) => s;\n",
      "broken/count.mjs": "export const count = (xs) => xs.length;\n",
      "plain/view.mjs": 'export const view = () => "a";\n',
      "busy/answer.mjs": 'export const answer = () => "hello";\n',
      "late/late.test.mjs": 'it("ends before its error", () => { setTimeout(() => { throw new Error("late"); }, 0); });\n'
        + 'it("waits", async () => { await new Promise((resolve) => setTimeout(resolve, 50)); });\n',
    });
    sha.guarded = commit(dir, "price never below zero", {
      "guarded/price.mjs": PRICES("export const price = (n) => Math.max(0, n) * 2;"),
      "guarded/price.test.mjs": 'import { price } from "./price.mjs";\nit("never goes below zero", () => expect(price(-1)).toBe(0));\nit("doubles", () => expect(price(2)).toBe(4));\n',
      "docs/prices.md": "A price is never below zero.\n",
    });
    sha.unguarded = commit(dir, "labels trimmed", {
      "unguarded/label.mjs": "export const label = (s) => s.trim();\n",
      "unguarded/label.test.mjs": 'import { label } from "./label.mjs";\nit("keeps a label", () => expect(label("a")).toBe("a"));\n',
    });
    sha.broken = commit(dir, "count off by one", {
      "broken/count.mjs": "export const count = (xs) => xs.length + 1;\n",
      "broken/count.test.mjs": 'import { count } from "./count.mjs";\nit("counts", () => expect(count([1])).toBe(1));\n',
    });
    sha.plain = commit(dir, "view says b", { "plain/view.mjs": 'export const view = () => "b";\n' });
    sha.docs = commit(dir, "docs only", { "docs/notes.md": "Notes.\n" });
    // The status bar's shape (18.11.): the fix line sits in a file the commit adds, and its test imports the file but checks
    // something else.
    sha.added = commit(dir, "status bar dark on the start screen", {
      "added/stackOptions.mjs": 'export const stackOptions = { title: "Start", statusBarStyle: "dark" };\n',
      "added/stackOptions.test.mjs": 'import { stackOptions } from "./stackOptions.mjs";\nit("names the screen", () => expect(stackOptions.title).toBe("Start"));\n',
    });
    sha.flaky = commit(dir, "answers capitalised", { "busy/answer.mjs": 'export const answer = () => "Hello";\n', "busy/answer.test.mjs": FLAKY_TEST });
    // The fix file changes again later, away from the fix's lines: the fix is no longer HEAD's.
    commit(dir, "tax", { "guarded/price.mjs": `${PRICES("export const price = (n) => Math.max(0, n) * 2;")}export const tax = (n) => n / 10;\n` });
  }, SLOW);

  afterAll(() => remove(dir));

  it("says guarded when a test fails without the fix, though later commits changed the fix's file, and leaves the tree as it was", () => {
    const before = state(dir);
    const result = check(dir, sha.guarded);
    expect(result.out).toMatch(/fix, reverted: guarded\/price\.mjs\n/);
    expect(result.out).toMatch(/test side, kept: guarded\/price\.test\.mjs\n/);
    expect(result.out).toMatch(/docs and tooling, kept: docs\/prices\.md\n/);
    expect(result.out).toMatch(/guarded\/price\.test\.mjs › never goes below zero: AssertionError/);
    expect(result.out).toMatch(/without the fix: running the 1 file with failures again…\n/);
    expect(result.out).toMatch(/with the fix back: running the 1 file with failures again…\n/);
    expect(result.out).not.toMatch(/flaky/);
    expect(result.last).toBe("guarded: 1 test fails without the fix (guarded/price.test.mjs)");
    expect(result.code).toBe(0);
    expect(state(dir)).toEqual(before);
  }, SLOW);

  it("says FLAKY, not guarded, when a test failed without the fix but not again", () => {
    rmSync(join(dir, ".git/busy-runs"), { force: true });
    const before = state(dir);
    const result = check(dir, sha.flaky);
    expect(result.out).toMatch(/busy\/answer\.test\.mjs › answers in time: Error: Test timed out/);
    expect(result.out).toMatch(/flaky, so not counted/);
    expect(result.last).toBe("FLAKY: no failure without the fix held on a rerun (busy/answer.test.mjs); nothing is proven");
    expect(result.code).toBe(2);
    expect(state(dir)).toEqual(before);
  }, SLOW);

  it("says UNPROVEN when the only failures show that a file the fix added is gone", () => {
    const before = state(dir);
    const result = check(dir, sha.added);
    expect(result.out).toMatch(/added\/stackOptions\.test\.mjs › \(the file\): .*Cannot find module/);
    expect(result.last).toBe("UNPROVEN: every test fails without the fix only because a file or export the fix added is gone"
      + " (added/stackOptions.test.mjs); delete the fix line by hand and run its tests");
    expect(result.code).toBe(2);
    expect(state(dir)).toEqual(before);
    // The run without the fix leaves nothing in the checkout's Vitest caches: once, Vitest cached the test with its import
    // unresolved, and every later `related` run counted it as affected by any change (here an unrelated one, now UNGUARDED).
    expect(check(dir, sha.plain).last).toMatch(/^no unit test covers this change/);
  }, SLOW);

  it("says UNGUARDED when the commit's test passes without the fix", () => {
    const before = state(dir);
    const result = check(dir, sha.unguarded);
    expect(result.last).toBe("UNGUARDED: suite green without the fix");
    expect(result.code).toBe(1);
    expect(state(dir)).toEqual(before);
  }, SLOW);

  it("says BROKEN when a test fails with the fix, and never reverts it", () => {
    const before = state(dir);
    const result = check(dir, sha.broken);
    expect(result.out).toMatch(/broken\/count\.test\.mjs › counts: AssertionError/);
    expect(result.out).not.toMatch(/without the fix: running/);
    expect(result.last).toBe("BROKEN: 1 test fails with the fix");
    expect(result.code).toBe(2);
    expect(state(dir)).toEqual(before);
  }, SLOW);

  it("refuses a change no unit test covers, and one that changes no code", () => {
    const plain = check(dir, sha.plain);
    expect(plain.last, plain.out).toMatch(/^no unit test covers this change: .*web harness/);
    expect(plain.code).toBe(2);
    const docs = check(dir, sha.docs);
    expect(docs.last).toMatch(/docs only: no code changed, only tests, docs or tooling; there is no fix to guard$/);
    expect(docs.code).toBe(2);
  }, SLOW);

  it("refuses to touch a fix file with uncommitted changes, and leaves them as they are", () => {
    const edited = `${readFileSync(join(dir, "guarded/price.mjs"), "utf8")}// the caller's edit\n`;
    write(dir, { "guarded/price.mjs": edited });
    const before = state(dir);
    const result = check(dir, sha.guarded);
    expect(result.last).toBe("uncommitted changes in the fix's files, which the check reverts: guarded/price.mjs; commit or set them aside first");
    expect(result.code).toBe(2);
    expect(state(dir)).toEqual(before);
    expect(readFileSync(join(dir, "guarded/price.mjs"), "utf8")).toBe(edited);
    git(dir, "checkout", "--", "guarded/price.mjs");
  }, SLOW);

  it("stops when later commits changed the fix's own lines, instead of guessing", () => {
    commit(dir, "price triples", { "guarded/price.mjs": PRICES("export const price = (n) => Math.max(0, n) * 3;") });
    const before = state(dir);
    const result = check(dir, sha.guarded);
    expect(result.last).toMatch(/^the fix no longer reverts cleanly against this tree .*: error: patch failed: guarded\/price\.mjs:1; check the commit out/);
    expect(result.code).toBe(2);
    expect(state(dir)).toEqual(before);
  }, SLOW);

  it("takes a Vitest run that fails outside every test for no outcome, not for a pass", async () => {
    const result = await vitestRunner(dir)({ files: ["late/late.test.mjs"] });
    expect(result.ok).toBe(false);
    expect(result.reason).toMatch(/^vitest exited 1 though no test failed/);
  }, SLOW);

  it("refuses usage errors, unknown commits and the first commit", () => {
    expect(check(dir, "--fast").code).toBe(2);
    expect(check(dir, "a", "b").code).toBe(2);
    expect(check(dir, "no-such-ref")).toMatchObject({ code: 2, last: "not a commit: no-such-ref" });
    expect(check(dir, git(dir, "rev-list", "--max-parents=0", "HEAD").trim()).last).toMatch(/base: the first commit, nothing to compare it with$/);
  }, SLOW);
});

describe("classify", () => {
  it("keeps tests, fixtures and test helpers, docs and tooling, and reverts code and data", () => {
    const kinds = {
      "apps/mobile/src/screens/documents/pageLink.test.ts": "test",
      "scripts/check-exec-bits.test.mjs": "test",
      "packages/uni/fixtures/ilias-pages/course-page.html": "test",
      "packages/uni/fixtures/ilias-markup.md": "test",
      "apps/mobile/src/services/testing/nodeDeps.ts": "test",
      "packages/core/src/central/testing.ts": "test",
      "apps/connector/src/testingScripts.ts": "test",
      "packages/core/src/study/testFixtures.ts": "test",
      "packages/uni/src/http/fakeTransport.ts": "test",
      "packages/connector/src/request.bench.ts": "test",
      "apps/connector/e2e/writes.e2e.ts": "test",
      "packages/connector/src/tools/golden/dates-default.json": "test",
      "packages/core/src/x/__snapshots__/view.test.ts.snap": "test",
      "apps/mobile/src/ui/look.snap": "test",
      "docs/screens.md": "docs",
      ".claude/skills/verify-app/features/touch.md": "docs",
      "scripts/README.md": "docs",
      "package-lock.json": "tooling",
      "apps/mobile/package.json": "tooling",
      "apps/mobile/vitest.config.ts": "tooling",
      "tsconfig.base.json": "tooling",
      ".github/workflows/checks.yml": "tooling",
      "packages/core/src/campus/contacts.ts": "fix",
      "apps/mobile/app/(seiten)/_layout.tsx": "fix",
      "packages/core/data/catalogs/ecoba-po2023.json": "fix",
      "apps/mobile/assets/licenses.json": "fix",
      "scripts/mac-sim-run.sh": "fix",
      "scripts/check-exec-bits.mjs": "fix",
      "apps/mobile/app.config.ts": "fix",
      "packages/core/src/sources/fakeness.ts": "fix",
    };
    expect(Object.fromEntries(Object.keys(kinds).map((path) => [path, classify(path)]))).toEqual(kinds);
  });
});

describe("reading Vitest's outcome", () => {
  const root = process.platform === "win32" ? "C:\\repo" : "/repo";
  const report = {
    testResults: [
      { name: `${root}/a/one.test.ts`.replaceAll("\\", "/"), status: "failed", message: "", assertionResults: [
        { fullName: "one passes", status: "passed" },
        { fullName: "one fails", status: "failed", failureMessages: ["AssertionError: expected 1 to be 2\n    at x"] },
      ] },
      { name: `${root}/a/two.test.ts`.replaceAll("\\", "/"), status: "failed", message: "Cannot find module './gone'", assertionResults: [] },
      { name: `${root}/b/three.test.ts`.replaceAll("\\", "/"), status: "passed", message: "", assertionResults: [{ fullName: "three", status: "passed" }] },
    ],
  };

  it("keys each file by its path in the repo, a file that didn't load by its error", () => {
    const outcomes = readReport(report, root);
    expect([...outcomes.keys()]).toEqual(["a/one.test.ts", "a/two.test.ts", "b/three.test.ts"]);
    expect(outcomes.get("a/one.test.ts")).toEqual({ passed: 1, failed: [{ name: "one fails", message: "AssertionError: expected 1 to be 2\n    at x" }], error: null });
    expect(outcomes.get("a/two.test.ts")).toEqual({ passed: 0, failed: [], error: "Cannot find module './gone'" });
    expect(failures(outcomes, ["a/one.test.ts", "a/two.test.ts", "b/three.test.ts"]).map(({ file, name }) => `${file} › ${name}`)).toEqual([
      "a/one.test.ts › one fails",
      "a/two.test.ts › (the file)",
    ]);
  });

  it("tells failures that only show a missing file or export from those that check behaviour", () => {
    const missing = [
      { name: "(the file)", message: "Error: something in a hook" },
      { name: "reads the source", message: "Error: ENOENT: no such file or directory, open 'x.ts'\n    at y" },
      { name: "calls it", message: "TypeError: rate is not a function" },
    ];
    expect(onlyMissing(missing)).toBe(true);
    expect(onlyMissing([...missing, { name: "checks", message: "AssertionError: expected 1 to be 2\nCannot find module in the stack" }])).toBe(false);
  });

  // A test with two failure messages, the first a missing file, read as missing only: the second, an assertion, was never read.
  it("reads every error in a test's joined failure messages, not only the first line", () => {
    const joined = "Error: ENOENT: no such file or directory, open 'x.ts'\n    at y\nAssertionError: expected 1 to be 2\n    at z";
    expect(onlyMissing([{ name: "both", message: joined }])).toBe(false);
    const twoMissing = "Error: Cannot find module './gone'\n    at y\nTypeError: rate is not a function\n    at z";
    expect(onlyMissing([{ name: "both", message: twoMissing }])).toBe(true);
  });

  it("splits a long file list into command lines Windows can start, in order", () => {
    const files = Array.from({ length: 1000 }, (_, n) => `apps/mobile/src/screens/some/deep/folder/file${n}.test.ts`);
    const split = parts(files);
    expect(split.length).toBeGreaterThan(1);
    expect(split.flat()).toEqual(files);
    for (const part of split) expect(part.join(" ").length).toBeLessThan(24_000);
  });
});
