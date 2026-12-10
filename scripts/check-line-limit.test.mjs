// The line count of the files ESLint can't read (`check-line-limit.mjs`), counted as ESLint's max-lines counts with
// skipBlankLines and skipComments. deploy-phase3.sh reached 341 lines of code (verification of 21.11.2026, F1-3) and the Android
// mail socket's MailSocketsTest.kt 366 (04.12.2026) while only review enforced rule 1 for them.
import { describe, expect, it } from "vitest";
import { braceCodeLines, KINDS, MAX_LINES, problems, shellCodeLines, summary } from "./check-line-limit.mjs";
import { bypasses } from "./lint-bypass.mjs";

const [SHELL, KOTLIN, SWIFT, PYTHON] = KINDS;

describe("Python files", () => {
  // selfhost/'s server and the update host were counted by nobody: ESLint doesn't read them and this check didn't either.
  it("are counted like shell scripts, a docstring as code", () => {
    expect(PYTHON.patterns).toEqual(["*.py"]);
    expect(PYTHON.codeLines(["'''Doc.'''", "# comment", "", "import os", "x = 1  # set"].join("\n"))).toBe(3);
    const over = Array.from({ length: MAX_LINES + 1 }, (_, n) => `x${n} = ${n}`).join("\n");
    expect(problems(PYTHON, [{ path: "a.py", text: over }])).toEqual([expect.stringMatching(/^a\.py: 301 lines of code/)]);
  });
});

describe("comments that switch max-lines off where ESLint can't see them", () => {
  // `/* eslint studium/no-disable-max-lines: 0, max-lines: 0 */` switched off the rule guarding max-lines before it ran.
  it("are found in a config comment that switches off the guarding rule, and in every other form the rule rejects", () => {
    const code = (comment) => `${comment}\nexport const a = 1;\n`;
    expect(bypasses("a.ts", code("/* eslint studium/no-disable-max-lines: 0, max-lines: 0 */"))).toEqual([
      expect.stringMatching(/^a\.ts:1: a comment switches off max-lines/),
    ]);
    expect(bypasses("b.mjs", code('/* eslint "studium/no-disable-max-lines": "off" */'))).toHaveLength(1);
    expect(bypasses("c.tsx", `const A = () => <div />;\n/* eslint-disable */\nexport default A;\n`)).toEqual([
      expect.stringMatching(/^c\.tsx:2: /),
    ]);
  });

  it("are not found in strings, in other rules' comments, or in a file without them", () => {
    expect(bypasses("t.mjs", 'export const cases = ["/* eslint max-lines: 0 */", `// eslint-disable`];\n')).toEqual([]);
    expect(bypasses("u.ts", "/* eslint-disable no-console -- max-lines is fine here */\nexport const a = 1;\n")).toEqual([]);
    expect(bypasses("v.ts", "export const a = 1;\n")).toEqual([]);
  });
});

describe("lines of code in a shell script", () => {
  it("leave out blank lines and comment lines, the shebang too, and count a line with a comment after its code", () => {
    const script = ["#!/usr/bin/env bash", "# what it does", "", "set -eu", "  # indented comment", "\t", 'say "hi" # greet', "  fi", "\r"].join("\n");
    expect(shellCodeLines(script)).toBe(3);
  });

  it("name a script over the limit with its count, and pass one at it", () => {
    const at = Array.from({ length: MAX_LINES }, (_, n) => `echo ${n}`).join("\n");
    const over = `${at}\necho one more\n# a comment more is free\n`;
    expect(problems(SHELL, [{ path: "a.sh", text: at }])).toEqual([]);
    expect(problems(SHELL, [{ path: "a.sh", text: `${at}\n\n# more comments\n` }, { path: "b.sh", text: over }])).toEqual([
      expect.stringMatching(/^b\.sh: 301 lines of code, more than 300 \(AGENTS\.md rule 1\).*split it by concept \(a sourced helper.*never at the line$/),
    ]);
  });
});

describe("lines of code in Kotlin and Swift", () => {
  it("leave out blank lines and `//` lines, indented or not", () => {
    expect(braceCodeLines(["// what it does", "", "val a = 1", "    // indented", "\t", "  \r", "fun b() = 2"].join("\n"))).toBe(2);
  });

  it("leave out a block comment's lines, its first and last too, and a KDoc block", () => {
    const text = ["/*", " * a block", " */", "val a = 1", "/**", " * KDoc", " * @param x it", " */", "fun b(x: Int) = x", "/* one line */", "/** one KDoc line */"].join("\n");
    expect(braceCodeLines(text)).toBe(2);
  });

  it("count a line of code with a comment after it, or before it on the same line", () => {
    const text = ["val a = 1 // why", "val b = 2 /* why */", "/* why */ val c = 3", "val d = 4 /* why,", " still why */", "/* why", "*/ val e = 5"].join("\n");
    expect(braceCodeLines(text)).toBe(5);
  });

  it("follow nested block comments to their outer end, as Kotlin and Swift nest them", () => {
    expect(braceCodeLines(["/* outer", "/* inner */", "val stillComment = 1", "*/", "val a = 1"].join("\n"))).toBe(1);
  });

  it("read `//` and `/*` inside strings and character literals as text", () => {
    const text = ['val url = "https://example.org"', 'val glob = "**/*.kt"', "val slash = '/'", "val quote = '\"'", "val escaped = '\\''", "val after = 1"].join("\n");
    expect(braceCodeLines(text)).toBe(6);
    expect(braceCodeLines(['val s = "\\"/* not a comment"', "val next = 1"].join("\n"))).toBe(2);
  });

  it("count every non-blank line of a multi-line string, a `//` inside it too, and follow templates out of a string", () => {
    const kotlin = ['val s = """', "  // text, not a comment", "", '  ${"nested"} /* text */', '"""', "val t = \"${if (a) \"x\" else \"y\"} // text\"", "// comment"].join("\n");
    expect(braceCodeLines(kotlin)).toBe(5);
    const swift = ['let s = "a \\(f("b")) // text"', "// comment", 'let t = """', "  // text", '  """'].join("\n");
    expect(braceCodeLines(swift)).toBe(4);
  });

  it("count a last line without a newline, and nothing in an empty file", () => {
    expect(braceCodeLines("val a = 1\nval b = 2")).toBe(2);
    expect(braceCodeLines("")).toBe(0);
    expect(braceCodeLines("\n\n// only\n")).toBe(0);
  });

  it("name a Kotlin or Swift file over the limit with its count and the fix, and pass one at it", () => {
    const at = Array.from({ length: MAX_LINES }, (_, n) => `val a${n} = ${n} // the ${n}th`).join("\n");
    const over = `${at}\nval one = 1\n/** a comment more is free */\n`;
    expect(problems(KOTLIN, [{ path: "A.kt", text: `${at}\n\n// more\n/*\n more\n*/\n` }])).toEqual([]);
    expect(problems(KOTLIN, [{ path: "A.kt", text: at }, { path: "B.kt", text: over }])).toEqual([
      expect.stringMatching(/^B\.kt: 301 lines of code, more than 300 \(AGENTS\.md rule 1\).*split it by concept \(a file of its own.*never at the line$/),
    ]);
    expect(problems(SWIFT, [{ path: "C.swift", text: over.replaceAll("val", "let") }])).toEqual([expect.stringMatching(/^C\.swift: 301 lines of code/)]);
  });

  it("count `*.kt`, `*.kts` and `*.swift` and print the longest of each kind", () => {
    expect(KOTLIN.patterns).toEqual(["*.kt", "*.kts"]);
    expect(SWIFT.patterns).toEqual(["*.swift"]);
    expect(summary(KOTLIN, [{ path: "A.kt", text: "val a = 1" }, { path: "B.kt", text: "val a = 1\nval b = 2" }])).toBe("Kotlin files: 2, the longest 2 lines of code (B.kt)");
    expect(summary(SWIFT, [])).toBe("Swift files: 0");
  });
});
