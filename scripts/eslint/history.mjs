#!/usr/bin/env node
/**
 * The app's own lint rules (`studium.mjs`) run on the app as it was at a past commit: proof that a rule catches a mistake that
 * was fixed by hand, and the count of what it would have flagged then. Each file of `apps/mobile/{app,src,widgets}` at <rev> is
 * linted as its text, with this tree's config and type information (a file gone since then has none, so only the syntax-only
 * checks see it).
 *
 *   node scripts/eslint/history.mjs <rev> [path…]     e.g. dd7d6954^ apps/mobile/src/screens/dates/calendarModel.ts
 */
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { ESLint } from "eslint";

const root = fileURLToPath(new URL("../..", import.meta.url));
const [rev, ...only] = process.argv.slice(2);
if (!rev) {
  console.error("usage: node scripts/eslint/history.mjs <rev> [path…]");
  process.exit(2);
}
const git = (...args) => execFileSync("git", ["-C", root, ...args], { encoding: "utf8", maxBuffer: 1 << 28 });
const paths = (only.length ? only : git("ls-tree", "-r", "--name-only", rev, "apps/mobile").split("\n"))
  .filter((path) => /^apps\/mobile\/(app|src|widgets)\/.*\.tsx?$/.test(path) && !/\.(test|d)\.ts$/.test(path));

const eslint = new ESLint({ cwd: root });
/** Findings per rule of the plugin, the two text rules always listed. */
const counts = { "studium/counted-noun": 0, "studium/meta-line": 0 };
let skipped = 0;
for (const path of paths) {
  const [result] = await eslint.lintText(git("show", `${rev}:${path}`), { filePath: path });
  if (result.messages.some((m) => m.fatal)) {
    skipped++;
    continue;
  }
  for (const m of result.messages) {
    if (!m.ruleId?.startsWith("studium/")) continue;
    counts[m.ruleId] = (counts[m.ruleId] ?? 0) + 1;
    console.log(`${path}:${m.line}:${m.column} ${m.ruleId}`);
  }
}
const found = Object.entries(counts).map(([id, n]) => `${id.slice("studium/".length)} ${n}`);
console.log(`${rev}: ${paths.length - skipped} files, ${found.join(", ")}${skipped ? `, ${skipped} not parsed` : ""}`);
