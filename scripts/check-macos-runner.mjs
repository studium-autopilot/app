#!/usr/bin/env node
// Fails when the macOS runner (.github/workflows/sim-shots.yml) stops being a tool that is started by hand for one build.
//
//   node scripts/check-macos-runner.mjs        (runs before `npm run lint`, from the repo root)
//
// - A workflow whose runs-on names a macOS runner (macos-*, xcode-*), or picks its runner with an expression (a matrix or an
//   input may give macOS), has `workflow_dispatch` as its only trigger. A macOS minute costs about ten times a Linux one and
//   comes out of the free allowance that keeps Checks running; runs are started deliberately, within it (AGENTS.md › Git). A
//   push, pull_request or schedule trigger would bill each push, pull request or day.
// - No committed file in apps/ holds the engine probe (scripts/engine-probe.tsx): the workflow copies it into one build only.
import { execFileSync } from "node:child_process";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

/** A runner label of GitHub's macOS images. */
const MACOS_LABEL = /(?<![\w.-])(?:macos-[\w.-]+|xcode-\d+)(?![\w.-])/i;
/** A runs-on value this check can't read the labels of: an expression, or a YAML alias. */
const UNREAD = /\$\{\{|\*/;
/** A string only the engine probe holds: its title. */
export const PROBE_MARKER = "Engine probe";

const uncommented = (line) => line.replace(/^\s*#.*$/, "").replace(/\s+#.*$/, "").trimEnd();

/** Each runs-on value of a workflow (comments aside): the rest of its line and the lines indented below it. */
export function runsOn(text) {
  const lines = text.split(/\r?\n/).map(uncommented);
  return lines.flatMap((line, i) => {
    const key = /^( *)(["']?)runs-on\2 *:(.*)$/.exec(line);
    if (!key) return [];
    const end = lines.findIndex((next, j) => j > i && next.trim() !== "" && /^ */.exec(next)[0].length <= key[1].length);
    return [[key[3], ...lines.slice(i + 1, end < 0 ? lines.length : end)].join("\n").trim()];
  });
}

/** How a workflow's jobs pick their runner: "macos" when a runs-on names a macOS label, "expression" when one can't be read. */
export function runner(text) {
  const values = runsOn(text);
  if (values.some((value) => MACOS_LABEL.test(value))) return "macos";
  return values.some((value) => UNREAD.test(value)) ? "expression" : null;
}

/** The events under a workflow's `on:`, or null when `on:` is missing, doubled or written in a form this check doesn't read. */
export function triggers(text) {
  const lines = text.split(/\r?\n/).map(uncommented);
  const top = lines.flatMap((line, i) => (/^[^\s]/.test(line) ? [i] : []));
  const ON = /^(["']?)on\1\s*:/;
  const on = top.filter((i) => ON.test(lines[i]));
  if (on.length !== 1) return null;
  const inline = lines[on[0]].replace(ON, "").trim();
  if (inline !== "") {
    const items = (/^\[(.*)\]$/.exec(inline)?.[1] ?? inline).split(",").map((s) => s.trim().replace(/^(["'])(.*)\1$/, "$2"));
    return items.every((s) => /^[a-z_]+$/.test(s)) ? items : null;
  }
  const end = top.find((i) => i > on[0]) ?? lines.length;
  const block = lines.slice(on[0] + 1, end).filter((line) => line.trim() !== "");
  if (block.length === 0) return null;
  const indent = /^ */.exec(block[0])[0].length;
  const events = [];
  for (const line of block) {
    const depth = /^ */.exec(line)[0].length;
    if (depth > indent) continue;
    const event = depth === indent && /^ *(?:- *)?(["']?)([a-z_]+)\1 *(?::.*)?$/.exec(line);
    if (!event) return null;
    events.push(event[2]);
  }
  return events;
}

/** The problems with the workflows given as [file name, text], and the names of the macOS ones that pass. */
export function workflowProblems(workflows) {
  const problems = [];
  const manual = [];
  for (const [name, text] of workflows) {
    const kind = runner(text);
    if (kind === null) continue;
    const runs = kind === "macos" ? "runs on macOS" : "picks its runner with an expression, which may give macOS,";
    const events = triggers(text);
    if (events === null) problems.push(`${name}: ${runs} and its on: is not one this check reads; write it as on: workflow_dispatch`);
    else if (events.join() !== "workflow_dispatch") {
      problems.push(`${name}: ${runs} but starts on ${events.join(", ")}; give it workflow_dispatch as its only trigger`);
    } else manual.push(name);
  }
  return { problems, manual };
}

/** Committed files under apps/ that hold the engine probe. */
export function probeCopies(root) {
  try {
    return execFileSync("git", ["grep", "-l", "-F", "-e", PROBE_MARKER, "--", "apps"], { cwd: root, encoding: "utf8" }).split("\n").filter(Boolean);
  } catch (error) {
    if (error.status === 1) return [];
    throw error;
  }
}

function main(root) {
  const dir = join(root, ".github/workflows");
  const files = readdirSync(dir).filter((name) => /\.ya?ml$/.test(name));
  const { problems, manual } = workflowProblems(files.map((name) => [`.github/workflows/${name}`, readFileSync(join(dir, name), "utf8")]));
  for (const file of probeCopies(root)) {
    problems.push(`${file}: holds the engine probe, which a screenshot build gets as a copy and never as a commit; remove it from the commit`);
  }
  if (problems.length > 0) {
    console.error(`The macOS runner would run unasked or ship its probe (${problems.length}):`);
    for (const line of problems) console.error(`  ${line}`);
    console.error("A macOS run is started by hand, within the free Actions allowance (AGENTS.md › Git); scripts/README.md › macOS runner.");
    process.exit(1);
  }
  console.log(`macOS runner: ${manual.join(", ") || "no workflow"} starts by hand only, and no committed app file holds the engine probe`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main(process.cwd());
