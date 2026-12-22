import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { docFiles, docProblems, workspaceScripts } from "./docs-check.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const context = {
  exists: (path) => ["apps/mobile/src/ui/text/format.ts", "docs"].includes(path),
  scripts: new Map([
    ["", new Set(["test", "lint"])],
    ["@studium-autopilot/uni", new Set(["canary:bundle"])],
  ]),
};

describe("docProblems", () => {
  it("names a path that moved, a script that doesn't exist, an npm command and a status line", () => {
    const text = [
      "Counted nouns go through `apps/mobile/src/ui/format.ts`.",
      "Run `pnpm run lint-all` and `pnpm --filter @studium-autopilot/uni run canary`.",
      "Then `npm run journeys -w apps/mobile`.",
      "The relay is live since 01.12.",
    ].join("\n");
    expect(docProblems("AGENTS.md", text, context)).toEqual([
      "AGENTS.md:1: no such path `apps/mobile/src/ui/format.ts`",
      "AGENTS.md:2: `@studium-autopilot/uni` has no script `canary`",
      "AGENTS.md:2: no root script `lint-all`",
      "AGENTS.md:3: the repo uses pnpm (`pnpm --filter <package> run <script>`), not npm",
      "AGENTS.md:4: status line: live state is read from the live system",
    ]);
  });

  it("passes existing paths and scripts, placeholders, globs and build output", () => {
    const text = [
      "`apps/mobile/src/ui/text/format.ts`, `docs/`, `apps/*/src`, `apps/<name>`, `packages/uni/dist/canary.mjs`.",
      "`pnpm test`, `pnpm run lint`, `pnpm install --frozen-lockfile`, `pnpm --filter @studium-autopilot/uni run canary:bundle`.",
    ].join("\n");
    expect(docProblems("docs/x.md", text, context)).toEqual([]);
  });
});

describe("the repo's docs", () => {
  it("name only paths and scripts that exist, use pnpm and carry no status lines", () => {
    const real = { exists: (path) => existsSync(join(root, path)), scripts: workspaceScripts(root) };
    const problems = docFiles(root).flatMap((file) => docProblems(file, readFileSync(join(root, file), "utf8"), real));
    expect(problems).toEqual([]);
  });
});
