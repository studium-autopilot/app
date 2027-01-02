/**
 * The install check's two halves (docs/desktop.md), as plain functions for `install-check.mjs` and its tests. The
 * shipped app takes no launch switch (`src/main/launch.ts`), so the check proves the lock on the installed exe, and drives the
 * app's screens on its copy of the release (`dist.mjs`, `artifacts/desktop-check`), after proving that copy is the release but
 * for the one value `SA_BUILD`.
 */
import { createHash } from "node:crypto";
import { extractFile, listPackage, statFile } from "@electron/asar";

/** The exit code of a refused start (`REFUSED_EXIT` in `src/main/launch.ts`). */
export const REFUSED_EXIT = 64;

/**
 * Starts of the installed exe that must be refused: the app's own switches, Chromium's and Node's doors into the page or the main
 * process, and the other spellings Chromium reads on Windows. `folder` is a throwaway path the start must not create, `ports`
 * two free ports nothing may listen on.
 */
export function refusedStarts(folder, [debugging, inspect]) {
  return [
    { arg: "--sa-query=saDemo%3Dworst" },
    { arg: `--sa-profile=${folder}`, folder },
    { arg: `--remote-debugging-port=${debugging}`, port: debugging },
    { arg: "--remote-debugging-pipe" },
    { arg: `--inspect=${inspect}`, port: inspect },
    { arg: "--js-flags=--allow-natives-syntax" },
    { arg: `--user-data-dir=${folder}`, folder },
    { arg: `--load-extension=${folder}`, folder },
    { arg: "--proxy-server=127.0.0.1:1" },
    { arg: "--ignore-certificate-errors" },
    { arg: `-remote-debugging-port=${debugging}`, port: debugging },
    { arg: `/remote-debugging-port=${debugging}`, port: debugging },
    { arg: `studiumautopilot://termine --remote-debugging-port=${debugging}`, port: debugging },
    { arg: "studiumautopilot://abgleich?code=1" },
  ];
}

/**
 * An `app.asar`'s files (not its folders) as `path → sha256`, paths with forward slashes. `@electron/asar` finds a nested entry
 * only by the path as it lists it, with the system's separator.
 */
export function asarFiles(archive) {
  const files = new Map();
  for (const listed of listPackage(archive, { isPack: false })) {
    const native = listed.replace(/^[\\/]/, "");
    if ("files" in statFile(archive, native)) continue;
    files.set(native.replace(/\\/g, "/"), createHash("sha256").update(extractFile(archive, native)).digest("hex"));
  }
  return files;
}

const BUILD_LINE = (kind) => new RegExp(`^var \\w+ = "${kind}";$`, "gm");

/**
 * The builds a `main.cjs` names (`SA_BUILD`, which esbuild writes as one top-level line, `src/main/launch.ts`): a release has
 * exactly `["release"]`, so it takes no launch switch whatever its exe is called.
 */
export const buildKinds = (main) =>
  [...main.matchAll(/^var \w+ = "(source|release|check)";$/gm)].map((match) => match[1]);

/**
 * What keeps the check's copy from being the release but for `SA_BUILD`, as sentences; none when it is. `release` and `check` are
 * each `{ files, main, fuses }`: `asarFiles`, the text of `dist/main.cjs`, and the exe's fuse wire as a list of entries.
 */
export function copyProblems(release, check) {
  const problems = [];
  const paths = new Set([...release.files.keys(), ...check.files.keys()]);
  for (const path of [...paths].sort()) {
    if (!release.files.has(path)) problems.push(`only in the check's copy: ${path}`);
    else if (!check.files.has(path)) problems.push(`only in the release: ${path}`);
    else if (path !== "dist/main.cjs" && release.files.get(path) !== check.files.get(path))
      problems.push(`differs: ${path}`);
  }
  const releaseLines = release.main.match(BUILD_LINE("release")) ?? [];
  if (releaseLines.length !== 1)
    problems.push(`the release's main.cjs has ${releaseLines.length} SA_BUILD lines, not 1`);
  else if (release.main.replace(releaseLines[0], releaseLines[0].replace('"release"', '"check"')) !== check.main) {
    problems.push("main.cjs differs in more than SA_BUILD");
  }
  if (release.fuses.join(",") !== check.fuses.join(",")) problems.push("the fuses differ");
  return problems;
}
