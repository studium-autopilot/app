#!/usr/bin/env node
// Fails when a file git tracks that ESLint can't read (shell, Kotlin, Swift, Python) has more than 300 lines of code (AGENTS.md
// rule 1). ESLint's `max-lines` counts every file the lint reads; this counts these the same way: blank lines and lines holding
// only comments don't count (a line of code with a comment after it does; a Python docstring is code). It also fails on a
// comment in a file the lint reads that would switch max-lines off where ESLint can't see it (scripts/lint-bypass.mjs).
//
//   node scripts/check-line-limit.mjs        (runs before `npm run lint`, from the repo root)
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { bypasses, PATTERNS as LINTED } from "./lint-bypass.mjs";

export const MAX_LINES = 300;

/** Lines of code in a shell script or a Python file: not blank, not only a comment (`#` first, the shebang too). */
export const shellCodeLines = (text) => text.split("\n").filter((line) => line.trim() !== "" && !line.trim().startsWith("#")).length;

const CLOSER_OPENS = { "}": "{", ")": "(" };

/**
 * Lines of code in Kotlin or Swift: a line counts when anything on it lies outside a comment. Comments are `//` to the end of
 * the line and `/* … *\/` blocks, KDoc included, nested as both languages nest them. Strings are followed (`"…"`, `"""…"""`,
 * with `${…}` and `\(…)` templates, escapes, Kotlin's `'…'`), so a `//` or `/*` inside one is text; a line inside a multi-line
 * string is code unless blank. Not followed, as no file here uses them: Swift's `#"…"#` and `/…/` regex literals, and Kotlin
 * raw strings' literal backslash before a quote.
 */
export const braceCodeLines = (text) => {
  const frames = [{ string: null, closer: null, depth: 0 }];
  let count = 0;
  let code = false;
  let comment = 0;
  let i = 0;
  while (i < text.length) {
    const c = text[i];
    const top = frames.at(-1);
    if (c === "\n") {
      if (code) count += 1;
      code = false;
      i += 1;
    } else if (comment > 0) {
      if (text.startsWith("/*", i)) comment += 1;
      else if (text.startsWith("*/", i)) comment -= 1;
      else {
        i += 1;
        continue;
      }
      i += 2;
    } else if (top.string !== null) {
      if (c.trim() !== "") code = true;
      if (c === "\\" && text[i + 1] === "(") {
        frames.push({ string: null, closer: ")", depth: 0 });
        i += 2;
      } else if (c === "\\" && text[i + 1] !== "\n") i += 2;
      else if (c === "$" && text[i + 1] === "{") {
        frames.push({ string: null, closer: "}", depth: 0 });
        i += 2;
      } else if (text.startsWith(top.string, i)) {
        frames.pop();
        i += top.string.length;
      } else i += 1;
    } else if (text.startsWith("//", i)) {
      const end = text.indexOf("\n", i);
      i = end === -1 ? text.length : end;
    } else if (text.startsWith("/*", i)) {
      comment = 1;
      i += 2;
    } else {
      if (c.trim() !== "") code = true;
      if (c === '"') {
        const quote = text.startsWith('"""', i) ? '"""' : '"';
        frames.push({ string: quote, closer: null, depth: 0 });
        i += quote.length;
      } else if (c === "'") {
        let j = i + 1;
        while (j < text.length && text[j] !== "'" && text[j] !== "\n") j += text[j] === "\\" ? 2 : 1;
        i = text[j] === "'" ? j + 1 : j;
      } else {
        if (top.closer !== null && c === CLOSER_OPENS[top.closer]) top.depth += 1;
        else if (top.closer !== null && c === top.closer) {
          if (top.depth === 0) frames.pop();
          else top.depth -= 1;
        }
        i += 1;
      }
    }
  }
  return code ? count + 1 : count;
};

/** Each kind of file the check counts: its pathspecs, its count, and where what two files share goes. */
export const KINDS = [
  { name: "shell scripts", patterns: ["*.sh"], codeLines: shellCodeLines, shared: "a sourced helper for what two scripts share" },
  { name: "Kotlin files", patterns: ["*.kt", "*.kts"], codeLines: braceCodeLines, shared: "a file of its own for what two share, such as test fixtures" },
  { name: "Swift files", patterns: ["*.swift"], codeLines: braceCodeLines, shared: "a file of its own for what two share, such as test fixtures" },
  { name: "Python files", patterns: ["*.py"], codeLines: shellCodeLines, shared: "a module of its own for what two share, such as test fixtures" },
];

/** One message per file over the limit, naming its count and the fix. */
export const problems = (kind, files) =>
  files
    .map(({ path, text }) => ({ path, lines: kind.codeLines(text) }))
    .filter(({ lines }) => lines > MAX_LINES)
    .map(({ path, lines }) => `${path}: ${lines} lines of code, more than ${MAX_LINES} (AGENTS.md rule 1): it holds more than one concept; split it by concept (${kind.shared}), never at the line`);

/** The longest file of a kind, for the line printed when all pass. */
export const summary = (kind, files) => {
  const counted = files.map(({ path, text }) => ({ path, lines: kind.codeLines(text) })).sort((a, b) => b.lines - a.lines);
  return counted.length === 0 ? `${kind.name}: 0` : `${kind.name}: ${counted.length}, the longest ${counted[0].lines} lines of code (${counted[0].path})`;
};

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const found = [];
  const lines = [];
  for (const kind of KINDS) {
    const paths = execFileSync("git", ["ls-files", "-z", "--", ...kind.patterns], { encoding: "utf8" }).split("\0").filter(Boolean);
    const files = paths.map((path) => ({ path, text: readFileSync(path, "utf8") }));
    found.push(...problems(kind, files));
    lines.push(summary(kind, files));
  }
  const linted = execFileSync("git", ["ls-files", "-z", "--", ...LINTED], { encoding: "utf8" }).split("\0").filter(Boolean);
  for (const path of linted) found.push(...bypasses(path, readFileSync(path, "utf8")));
  lines.push(`files the lint reads: ${linted.length}, none switches max-lines off`);
  for (const problem of found) console.error(problem);
  if (found.length === 0) console.log(lines.join("; "));
  process.exit(found.length === 0 ? 0 : 1);
}
