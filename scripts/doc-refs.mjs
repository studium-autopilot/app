#!/usr/bin/env node
/**
 * References to the docs from anywhere in the repo ("docs/relay.md", "docs/relay.md › Rows", "README.md → Web harness")
 * must lead somewhere: the file exists, and each section named after › or → starts a heading or a bold label of that file.
 * A comment that points at a deleted or renamed section sends the next reader on a search for nothing.
 *
 *   node scripts/doc-refs.mjs            prints the broken references, exits 1 when there is one
 *   node scripts/doc-refs.mjs --fix      drops references to missing files and missing sections (keeps the file name)
 */
import { execSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const SOURCES = /\.(ts|tsx|mjs|cjs|js|md|kt|swift|sh|ya?ml|gradle|py)$/;
/** A doc path, then optional sections, each after › or → and ending before punctuation that closes the reference. */
const REF =
  /`?((?:docs\/[\w-]+|README|AGENTS|CONTRIBUTING|SECURITY|selfhost\/README|scripts\/README)\.md)`?((?:\s*[›→]\s*[^›→)\],;:"`\n]+)*)/g;

/** Headings and bold labels of a markdown text, lower-cased: the places a section reference may name. */
export function anchors(markdown) {
  return [...markdown.matchAll(/^#+\s+(.+)$/gm), ...markdown.matchAll(/\*\*([^*\n]+)\*\*/g)].map((m) =>
    m[1].replaceAll("`", "").trim().toLowerCase(),
  );
}

/** The doc references in a line: where they are, the doc, and the section names. */
export function docRefs(line) {
  return [...line.matchAll(REF)].map((m) => ({
    start: m.index,
    end: m.index + m[0].length,
    doc: m[1],
    sections: m[2]
      .split(/[›→]/)
      .map((s) => s.replace(/\s+\(.*$|\.\s*$|\s+(says|lists|has)\b.*$/, "").trim())
      .filter(Boolean),
  }));
}

/** Whether `section` names one of `docAnchors`: a heading holds it ("Deploying" in "Running locally and Deploying"), or
 * it starts with a heading (a section cited with its subtitle). */
export function resolves(section, docAnchors) {
  const s = section.toLowerCase();
  return docAnchors.some((a) => a.includes(s) || (a.length >= 4 && s.startsWith(a)));
}

/** Broken references in one file's text; `docAnchors(doc)` is null for a doc that doesn't exist. */
export function refProblems(file, text, docAnchors) {
  const problems = [];
  text.split("\n").forEach((line, i) => {
    for (const ref of docRefs(line)) {
      const found = docAnchors(ref.doc);
      if (!found) problems.push({ file, line: i + 1, ref, why: `no such doc ${ref.doc}` });
      else {
        const missing = ref.sections.find((s) => !resolves(s, found));
        if (missing) problems.push({ file, line: i + 1, ref, why: `${ref.doc} has no section "${missing}"` });
      }
    }
  });
  return problems;
}

/** A line with its broken references taken out: a missing section falls back to its file, a missing file goes. */
export function fixLine(line, docAnchors) {
  let out = line;
  for (const ref of docRefs(line).reverse()) {
    const found = docAnchors(ref.doc);
    if (found && ref.sections.every((s) => resolves(s, found))) continue;
    const before = out.slice(0, ref.start);
    const after = out.slice(ref.end);
    if (found) {
      out = `${before}${ref.doc}${after}`;
    } else if (/\(\s*$/.test(before) && /^\s*\)/.test(after)) {
      out = before.replace(/\s*\(\s*$/, "") + after.replace(/^\s*\)/, "");
    } else if (/,\s*$/.test(before)) {
      out = before.replace(/,\s*$/, "") + after;
    } else if (/^\s*,\s*/.test(after)) {
      out = before + after.replace(/^\s*,\s*/, "");
    } else if (/^\s*[›→]?\s*$/.test(after) || /^\s*\)/.test(after)) {
      out = before.replace(/[\s;,]+$/, "") + after;
    }
  }
  return out;
}

function repo() {
  const files = execSync("git ls-files", { cwd: ROOT, encoding: "utf8" })
    .split("\n")
    .filter(
      (f) =>
        SOURCES.test(f) &&
        f !== "docs/datenschutz.md" &&
        !/^scripts\/doc-refs(\.test)?\.mjs$/.test(f) &&
        existsSync(join(ROOT, f)),
    );
  const cache = new Map();
  const docAnchors = (doc) => {
    if (!cache.has(doc)) {
      const path = join(ROOT, doc);
      cache.set(doc, existsSync(path) ? anchors(readFileSync(path, "utf8")) : null);
    }
    return cache.get(doc);
  };
  return { files, docAnchors };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { files, docAnchors } = repo();
  if (process.argv.includes("--fix")) {
    for (const file of files) {
      const text = readFileSync(join(ROOT, file), "utf8");
      const fixed = text
        .split("\n")
        .map((line) => fixLine(line, docAnchors))
        .join("\n");
      if (fixed !== text) writeFileSync(join(ROOT, file), fixed);
    }
  }
  const problems = files.flatMap((file) => refProblems(file, readFileSync(join(ROOT, file), "utf8"), docAnchors));
  for (const p of problems) console.log(`${p.file}:${p.line}: ${p.why}`);
  console.log(`${problems.length} broken doc reference(s)`);
  process.exit(problems.length ? 1 : 0);
}
