import { describe, expect, it } from "vitest";
import { reviewProblem, windowsProblems } from "./update-gate.mjs";

const COMMIT = "a".repeat(40);
const pull = { number: 7, merged_at: "2027-01-02T10:00:00Z", merge_commit_sha: COMMIT, checksPassed: false };

describe("update-gate.mjs", () => {
  it("lets only a merged pull request's commit with green Checks through", () => {
    expect(reviewProblem(COMMIT, [pull], true)).toBeNull();
    // A release branch's own commits get no run: the head that was merged had one.
    expect(reviewProblem(COMMIT, [{ ...pull, checksPassed: true }], false)).toBeNull();
    expect(reviewProblem(COMMIT, [pull], false)).toContain("Checks passed neither on aaaaaaaaa nor on the head of #7");
    for (const other of [[], [{ ...pull, merged_at: null }], [{ ...pull, merge_commit_sha: "b".repeat(40) }]])
      expect(reviewProblem(COMMIT, other, true)).toContain("only a merged one");
  });

  const fix = (changed, commit = "[]") =>
    windowsProblems({ version: "2.0.0", shipped: "c".repeat(40), changed, schema: { shipped: "[]", commit } });

  it("lets a fix of the page through and says what of it only the Store brings", () => {
    expect(fix(["apps/mobile/src/ui/Row.tsx", "docs/desktop.md", "apps/desktop/src/main/ipc.test.ts"])).toEqual({
      problems: [],
      warnings: [],
    });
    const mixed = fix([
      "packages/uni/src/config.ts",
      "apps/desktop/src/main/window.ts",
      "packages/bridge/src/schema.ts",
    ]);
    expect(mixed.problems).toEqual([]);
    expect(mixed.warnings[0]).toContain("packages/uni/src/config.ts, apps/desktop/src/main/window.ts");
  });

  it.each([
    "apps/desktop/src/channels.ts",
    "apps/desktop/src/preload/preload.ts",
    "apps/desktop/src/main/ipcSchemas.ts",
    "packages/bridge/src/desktopBridge.ts",
  ])("refuses a fix that changes %s, which page and main process share", (file) => {
    expect(fix([file]).problems[0]).toContain(file);
  });

  it("refuses another certificate, a migration the built-in page can't read, and a version nobody has", () => {
    expect(fix(["apps/mobile/certs/certificate.pem"]).problems[0]).toContain("would refuse the fix");
    expect(fix(["packages/bridge/src/schema.ts"], "[{ breaksOlder: true }]").problems[0]).toContain(
      "breaks older readers",
    );
    expect(windowsProblems({ version: "2.0.1", shipped: undefined, changed: [], schema: null }).problems[0]).toContain(
      "no submitted Store package of 2.0.1",
    );
  });
});
