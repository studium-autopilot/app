#!/usr/bin/env node
// Fails when a repo doc gains a status or history line (AGENTS.md convention 14): a stale "live since" or "not yet" misleads the
// next agent once the live system moved on. Only phrases that are almost never anything else count (precision over recall); a
// dated attribution of a rule or reason, "(Philip, 11.11.)", is provenance and never matches. Text in code spans and fences is
// skipped. The docs written before the rule are in `doc-status-baseline.json` (count per file and phrase), which only shrinks.
//
//   node scripts/check-doc-status.mjs                    (runs before `npm run lint`, from the repo root)
//   node scripts/check-doc-status.mjs --shrink-baseline  (after trimming a doc: lowers its entries, never raises one)
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

export const BASELINE = "scripts/doc-status-baseline.json";
/** The docs the rule covers; the privacy policy is generator output, never edited by hand. */
export const DOC_GLOBS = ["docs/*.md", "scripts/*.md", "apps/*.md", "packages/*.md", "selfhost/*.md", ".claude/skills/verify-app/*.md"];
export const EXCLUDED = new Set(["docs/datenschutz.md"]);

const DATE = String.raw`\d{1,2}\.\d{1,2}\.`;
/** Each phrase: its baseline key and its pattern. */
export const PHRASES = [
  ["live since", /\blive since\b/i],
  ["went live", /\b(?:went|gone|goes) live\b/i],
  ["not live", /\bnot (?:yet )?live\b/i],
  ["since <date>", new RegExp(String.raw`\bsince ${DATE}`, "i")],
  ["until <date>", new RegExp(String.raw`\buntil ${DATE}`, "i")],
  ["deployed <date>", new RegExp(String.raw`\bdeployed (?:on|since) ${DATE}`, "i")],
  ["phase <n>", /\bphase [1-9]\b/i],
  ["Not yet section", /^\s*(?:[-*]\s+)?(?:#+\s*|\*\*)?not yet\b|\*\*not yet\b/i],
  ["checkbox", /^\s*[-*] \[[ xX]\]/],
];

export const FIX =
  "say what holds now, or cut it: live state is read from the live system (machine facts: the fleet repo), open work goes to " +
  "the private roadmap, a rule's provenance stays as \"(Philip, DD.MM.)\" (AGENTS.md convention 14)";

/** Every status or history phrase in a doc, with its line number; code fences and code spans don't count. */
export const findPhrases = (text) => {
  const found = [];
  let fenced = false;
  text.split("\n").forEach((raw, index) => {
    if (/^\s*(?:```|~~~)/.test(raw)) {
      fenced = !fenced;
      return;
    }
    if (fenced) return;
    const line = raw.replace(/`[^`]*`/g, "``");
    for (const [phrase, pattern] of PHRASES) if (pattern.test(line)) found.push({ line: index + 1, phrase });
  });
  return found;
};

const countBy = (found) => {
  const counts = {};
  for (const { phrase } of found) counts[phrase] = (counts[phrase] ?? 0) + 1;
  return counts;
};

/** Messages for docs over the baseline (new lines) and under it (a trim the baseline must follow). */
export const problems = (docs, baseline) => {
  const messages = [];
  for (const { path, text } of docs) {
    const found = findPhrases(text);
    const counts = countBy(found);
    const allowed = baseline[path] ?? {};
    for (const phrase of new Set([...Object.keys(counts), ...Object.keys(allowed)])) {
      const has = counts[phrase] ?? 0;
      const may = allowed[phrase] ?? 0;
      if (has > may) {
        const lines = found.filter((f) => f.phrase === phrase).map((f) => `${path}:${f.line}`);
        const known = may === 0 ? "" : ` (the baseline knows ${may} of these ${has})`;
        messages.push(`${lines.join(", ")}: status or history in a doc ("${phrase}")${known}: ${FIX}`);
      } else if (has < may) {
        messages.push(`${path}: ${has} "${phrase}" left, the baseline lists ${may}: run \`node scripts/check-doc-status.mjs --shrink-baseline\``);
      }
    }
  }
  for (const path of Object.keys(baseline)) {
    if (!docs.some((doc) => doc.path === path)) messages.push(`${path}: in ${BASELINE} but no longer a doc: run \`node scripts/check-doc-status.mjs --shrink-baseline\``);
  }
  return messages;
};

/** The baseline lowered to what the docs hold now; an entry never rises, and empty ones go. */
export const shrink = (docs, baseline) => {
  const next = {};
  for (const { path, text } of docs) {
    const counts = countBy(findPhrases(text));
    const entry = {};
    for (const [phrase, may] of Object.entries(baseline[path] ?? {})) {
      const keep = Math.min(may, counts[phrase] ?? 0);
      if (keep > 0) entry[phrase] = keep;
    }
    if (Object.keys(entry).length > 0) next[path] = entry;
  }
  return next;
};

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const paths = execFileSync("git", ["ls-files", "-z", "--", ...DOC_GLOBS], { encoding: "utf8" }).split("\0").filter((p) => p && !EXCLUDED.has(p));
  const docs = paths.map((path) => ({ path, text: readFileSync(path, "utf8").replace(/\r\n/g, "\n") }));
  const baseline = JSON.parse(readFileSync(BASELINE, "utf8"));
  if (process.argv.includes("--shrink-baseline")) {
    writeFileSync(BASELINE, `${JSON.stringify(shrink(docs, baseline), null, 1)}\n`);
    console.log(`${BASELINE} shrunk to the docs as they are`);
    process.exit(0);
  }
  const found = problems(docs, baseline);
  for (const problem of found) console.error(problem);
  if (found.length === 0) {
    const known = Object.values(baseline).flatMap(Object.values).reduce((a, b) => a + b, 0);
    console.log(`docs: ${docs.length}, no new status or history line; ${known} known in ${Object.keys(baseline).length} docs`);
  }
  process.exit(found.length === 0 ? 0 : 1);
}
