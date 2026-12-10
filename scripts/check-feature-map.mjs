#!/usr/bin/env node
// Fails when the verification map (.claude/skills/verify-app) points at code that is not there.
//
//   node scripts/check-feature-map.mjs        (runs before `npm run lint`, from the repo root)
//
// The map must stay ground truth, so it cites code by name, never by line: `path#symbol` (the file exists and declares the
// symbol: function, const, class, type, interface, enum, a Swift struct or func, a re-export), `path#a.b` (declares `a` and has
// a member `b`), `docs/x.md#slug` (a heading). Every other repo path in a code span must exist; in the first column of a table
// a bare name (`b.ts` after `dir/a.ts`) is a sibling of the last full path. Relative links must reach their file and heading.
// `file.ts:123` is refused: line numbers drift with every commit.
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { dirname, join, posix, relative, resolve } from "node:path";

const root = process.cwd();
const skill = join(root, ".claude/skills/verify-app");
const files = [join(skill, "SKILL.md"), ...readdirSync(join(skill, "features")).filter((f) => f.endsWith(".md")).map((f) => join(skill, "features", f))];

const ROOTS = "(?:apps|packages|scripts|docs|selfhost|\\.github|\\.claude)/";
const ANCHOR = new RegExp(`(?<![\\w./-])(${ROOTS}[^\\s\`'"<>*…,;|]+?)#([A-Za-z_$][\\w$]*(?:\\.[A-Za-z_$][\\w$]*)*)`, "g");
const PATH = new RegExp(`(?<![\\w./#-])(${ROOTS}[^\\s\`'"()<>,;|]*)`, "g");
const LINE_CITATION = /\b[\w./-]+\.(?:tsx?|mjs|js|swift|json|sh|md):\d+/g;
const LINK = /\[[^\]]*\]\(([^)\s]+)\)/g;
const CODE_SPAN = /`([^`]+)`/g;
const SIBLING = /^[\w.-]+(?:\/[\w.-]+)*(?:\.\w+|\/)$/;

const cache = new Map();
const text = (path) => {
  if (!cache.has(path)) cache.set(path, readFileSync(path, "utf8"));
  return cache.get(path);
};
const escape = (s) => s.replace(/[$]/g, "\\$");

/** GitHub's heading ids: lower case, punctuation dropped, spaces as hyphens. */
const slugs = (path) => {
  const counts = new Map();
  const result = new Set();
  for (const line of text(path).split("\n")) {
    const heading = /^#{1,6}\s+(.*?)\s*#*\s*$/.exec(line);
    if (!heading) continue;
    const base = heading[1].replace(/`/g, "").toLowerCase().replace(/[^\p{L}\p{N}\s_-]/gu, "").replace(/\s/g, "-");
    const n = counts.get(base) ?? 0;
    counts.set(base, n + 1);
    result.add(n === 0 ? base : `${base}-${n}`);
  }
  return result;
};

const declares = (path, name) => {
  const source = text(path);
  const n = escape(name);
  if (path.endsWith(".md")) return slugs(path).has(name);
  if (path.endsWith(".json")) return new RegExp(`"${n}"\\s*:`).test(source);
  const declaration = new RegExp(
    `(?:^|[\\s;{(])(?:export\\s+)?(?:default\\s+)?(?:declare\\s+)?(?:async\\s+)?(?:abstract\\s+)?` +
      `(?:function\\*?|const|let|var|class|type|interface|enum|namespace|struct|func|protocol|actor|extension)\\s+${n}\\b`,
    "m",
  );
  return (
    declaration.test(source) ||
    new RegExp(`export\\s*\\{[^}]*\\b${n}\\b[^}]*\\}`).test(source) ||
    new RegExp(`^${n}\\s*\\(\\)\\s*\\{`, "m").test(source)
  );
};

const hasMember = (path, member) => new RegExp(`(?:^|[\\s,{(.])${escape(member)}\\s*[:(=?]`, "m").test(text(path));

const problems = [];
let anchors = 0;
let paths = 0;
let links = 0;

const checkAnchor = (where, path, symbol) => {
  anchors++;
  const full = join(root, path);
  if (!existsSync(full) || !statSync(full).isFile()) return problems.push(`${where}: ${path}#${symbol}: no such file`);
  const [name, ...members] = symbol.split(".");
  if (!declares(full, name)) return problems.push(`${where}: ${path}#${symbol}: ${path.endsWith(".md") ? "no such heading" : `\`${name}\` is not declared there`}`);
  for (const member of members) if (!hasMember(full, member)) return problems.push(`${where}: ${path}#${symbol}: no member \`${member}\``);
};

const checkPath = (where, path) => {
  if (/[<>*…{}]/.test(path)) return;
  paths++;
  if (!existsSync(join(root, path.replace(/(?::[\d–-]+)?[.:]*$/, "")))) problems.push(`${where}: ${path}: no such file or directory`);
};

/** A paragraph or list item may wrap a code span or link onto its next lines, so they are read as one block; a table row is a
 * block of its own. Yields [first line number, text]. */
const blocks = (source) => {
  const result = [];
  let start = 0;
  let lines = [];
  const flush = () => lines.length > 0 && result.push([start, lines.join("\n")]);
  source.split("\n").forEach((line, i) => {
    if (line.trim() === "" || line.startsWith("|")) {
      flush();
      lines = [];
      if (line.startsWith("|")) result.push([i, line]);
      return;
    }
    if (lines.length === 0) start = i;
    lines.push(line);
  });
  flush();
  return result;
};

for (const file of files) {
  const name = relative(root, file).replaceAll("\\", "/");
  for (const [start, block] of blocks(text(file))) {
    const at = (index) => `${name}:${start + 1 + block.slice(0, index).split("\n").length - 1}`;
    if (block.split("`").length % 2 === 0) problems.push(`${at(0)}: unbalanced backtick in this paragraph`);
    for (const m of block.matchAll(LINE_CITATION)) problems.push(`${at(m.index)}: ${m[0]}: cite code as path#symbol, not by line`);
    for (const m of block.matchAll(LINK)) {
      const target = m[1];
      if (/^[a-z]+:/.test(target) || target.startsWith("#")) continue;
      links++;
      const [path, slug] = target.split("#");
      const full = resolve(dirname(file), decodeURI(path));
      if (!existsSync(full)) problems.push(`${at(m.index)}: link ${target}: no such file`);
      else if (slug && full.endsWith(".md") && !slugs(full).has(decodeURI(slug))) problems.push(`${at(m.index)}: link ${target}: no such heading`);
    }
    const firstCell = block.startsWith("|") ? block.split("|")[1] : null;
    let base = null;
    for (const span of block.matchAll(CODE_SPAN)) {
      const where = at(span.index);
      const code = span[1].replace(/\s*\n\s*/g, " ");
      const inFirstCell = firstCell !== null && span.index < firstCell.length + 1;
      for (const m of code.matchAll(ANCHOR)) checkAnchor(where, m[1], m[2]);
      const stripped = code.replace(ANCHOR, "");
      const full = [...stripped.matchAll(PATH)].map((m) => m[1]);
      for (const path of full) checkPath(where, path);
      if (!inFirstCell) continue;
      if (full.length > 0) base = posix.dirname(full.at(-1));
      else if (base && SIBLING.test(code) && !code.startsWith(".")) checkPath(where, posix.join(base, code) + (code.endsWith("/") ? "/" : ""));
    }
  }
}

if (problems.length > 0) {
  console.error(`The verification map cites code that is not there (${problems.length}):`);
  for (const line of problems) console.error(`  ${line}`);
  console.error("Fix the citation in .claude/skills/verify-app (path#symbol, an existing path), then rerun.");
}

// The journey suite's manifest against the map: each journey's area and the sub-features it covers exist, every area of the
// feature table has a journey or a reason, and every journey's arguments are web-shot's (scripts/journey-map.mjs).
const { JOURNEYS } = await import("./journeys.mjs");
const { journeyMapProblems } = await import("./journey-map.mjs");
const journeyProblems = journeyMapProblems(skill);
if (journeyProblems.length > 0) {
  console.error(`The journey suite doesn't match the verification map (${journeyProblems.length}):`);
  for (const line of journeyProblems) console.error(`  ${line}`);
  console.error("Fix scripts/journeys.mjs (an id the feature file names, a journey or an UNCOVERED reason per area), then rerun.");
}
if (problems.length > 0 || journeyProblems.length > 0) process.exit(1);
console.log(`feature map: ${anchors} anchors, ${paths} paths and ${links} links resolve; ${JOURNEYS.length} journeys match it`);
