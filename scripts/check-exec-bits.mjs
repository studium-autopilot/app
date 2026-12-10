#!/usr/bin/env node
// Fails when a script that is run by its path isn't committed as executable (mode 100755).
//
//   node scripts/check-exec-bits.mjs        (runs before `npm run lint`, from the repo root)
//
// The PC's checkout has core.fileMode=false, and Git Bash runs a script without the bit, so a missing bit shows nowhere until a
// checkout that honours it (the macOS runner, a Mac, Linux) runs the script: "Permission denied", exit 126. Checked from the
// modes git records (`git ls-files -s`), never from the disk:
// - every committed *.sh, sourced ones included: one rule, and a sourced script that is later run by path still works;
// - every committed file a workflow's step runs by path (`scripts/x.sh`, `fp=$(scripts/x.sh)`, not `node scripts/x.mjs`).
import { execFileSync } from "node:child_process";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

export const EXECUTABLE = "100755";

/** The mode of each committed file, from `git ls-files -s` output. */
export function modes(lsFiles) {
  const map = new Map();
  for (const line of lsFiles.split("\n")) {
    const entry = /^(\d{6}) [0-9a-f]+ \d\t(.+)$/.exec(line);
    if (entry) map.set(entry[2], entry[1]);
  }
  return map;
}

const uncommented = (line) => line.replace(/^\s*#.*$/, "").replace(/\s+#.*$/, "");

/**
 * The repo paths a workflow runs as commands: a path with a scripts/ directory in it, at the start of a command (a line, `run:`,
 * `$(`, after `;`, `&`, `|`, `!`, `then`, `do`, `else`, `exec`). A path after an interpreter (`node`, `bash`) needs no bit.
 */
export function runByPath(text) {
  const found = new Set();
  const COMMAND = /(?:^\s*(?:-\s*)?(?:run:\s*)?|\$\(\s*|[;&|!]\s*|\b(?:then|do|else|exec)\s+)(?:\.\/)?((?:[\w.-]+\/)*scripts\/[\w./-]+)/g;
  for (const line of text.split(/\r?\n/).map(uncommented)) {
    for (const match of line.matchAll(COMMAND)) found.add(match[1]);
  }
  return [...found].sort();
}

/** The problems with the committed modes (a Map of path to mode) and the workflows given as [file name, text]. */
export function modeProblems(committed, workflows) {
  const problems = [];
  const reasons = new Map();
  for (const path of committed.keys()) if (path.endsWith(".sh")) reasons.set(path, "a shell script");
  for (const [name, text] of workflows) {
    for (const path of runByPath(text)) {
      if (!committed.has(path)) problems.push(`${name}: runs ${path} by path, which isn't a committed file`);
      else reasons.set(path, `run by path in ${name}`);
    }
  }
  for (const [path, reason] of [...reasons].sort(([a], [b]) => a.localeCompare(b))) {
    const mode = committed.get(path);
    if (mode !== EXECUTABLE) problems.push(`${path} (${reason}) has mode ${mode}; fix: git update-index --chmod=+x ${path}`);
  }
  return { problems, checked: reasons.size };
}

function main(root) {
  const committed = modes(execFileSync("git", ["ls-files", "-s"], { cwd: root, encoding: "utf8" }));
  const dir = join(root, ".github/workflows");
  const files = readdirSync(dir).filter((name) => /\.ya?ml$/.test(name));
  const workflows = files.map((name) => [`.github/workflows/${name}`, readFileSync(join(dir, name), "utf8")]);
  const { problems, checked } = modeProblems(committed, workflows);
  if (problems.length > 0) {
    console.error(`Scripts that a checkout honouring file modes can't run (${problems.length}):`);
    for (const line of problems) console.error(`  ${line}`);
    console.error("This PC's git ignores the bit (core.fileMode=false), so set it in the index and commit that.");
    process.exit(1);
  }
  console.log(`Exec bits: all ${checked} shell scripts and scripts run by path are committed as ${EXECUTABLE}`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main(process.cwd());
