import { execSync } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { anchors, docRefs, refProblems, resolves } from "./doc-refs.mjs";

const relay = anchors("# Relay\n## Going live\n- **Rows:** seven a PUT\n## Creating a space (`gate/`)\n");
const docAnchors = (doc) => (doc === "docs/relay.md" ? relay : null);

describe("doc references", () => {
  it("reads the doc and its sections, cut where the reference ends", () => {
    expect(docRefs("the bucket (docs/relay.md › Going live), then")).toMatchObject([
      { doc: "docs/relay.md", sections: ["Going live"] },
    ]);
    expect(docRefs("`docs/relay.md` › Creating a space: one gate")[0]?.sections).toEqual(["Creating a space"]);
  });

  it("resolves a section that a heading or bold label holds", () => {
    expect(resolves("Rows", relay)).toBe(true);
    expect(resolves("Creating a space", relay)).toBe(true);
    expect(resolves("Budgets", relay)).toBe(false);
  });

  it("names references to a missing doc or section", () => {
    const text = "a (docs/relay.md › Budgets)\nb (docs/design.md)\nc (docs/relay.md › Rows)";
    expect(refProblems("x.ts", text, docAnchors).map((p) => [p.line, p.why])).toEqual([
      [1, 'docs/relay.md has no section "Budgets"'],
      [2, "no such doc docs/design.md"],
    ]);
  });

  it("names a numbered rule of AGENTS.md, which has none", () => {
    expect(
      refProblems("x.ts", "a (AGENTS.md rule 10)\nb (AGENTS.md)", (d) => (d === "AGENTS.md" ? [] : null)),
    ).toMatchObject([{ line: 1, why: "AGENTS.md has no numbered rules" }]);
  });
});

describe("the repo", () => {
  it("has no doc reference that leads nowhere", () => {
    const script = join(dirname(fileURLToPath(import.meta.url)), "doc-refs.mjs");
    expect(execSync(`node "${script}"`, { encoding: "utf8" }).trim().split("\n").at(-1)).toBe(
      "0 broken doc reference(s)",
    );
  });
});
