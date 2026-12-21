#!/usr/bin/env node
/**
 * The gates, artifact plan and closing checklist of `release.sh train` (scripts/release-train.sh, docs/release.md):
 *
 *   node scripts/release-train.mjs preflight <records dir> <commit> <runs>  the commit is on origin/main, Checks passed on it,
 *                                                                          and its version is higher than every other commit's
 *                                                                          build, Store package or APK in the ledger
 *   node scripts/release-train.mjs plan <records dir> <commit>              key=value lines of the commit's version, runtimes and
 *                                                                          any artifacts already built for this exact commit
 *   node scripts/release-train.mjs fingerprints <file> <commit>            `release.sh fingerprint <commit>`'s output: neither
 *                                                                          platform changed native code on an already-built runtime
 *   node scripts/release-train.mjs package <records dir> <commit> <appx>   the ledger's line of the Store package the train made
 *   node scripts/release-train.mjs checklist <records dir> <commit> <appx> [--dry-run]
 *                                                                          Philip's test-first and promote-together checklist
 *
 * Exit 1 with the reason and what to do when a gate refuses. Run from the repo: git asks about it.
 */
import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { basename, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { appendEntry, fileSha256, latest, readLedger } from "./release-ledger.mjs";
import { configFacts, readRecords } from "./release-sources.mjs";
import { compareVersions } from "./testflight-check.mjs";

const VERSIONED_CHANNELS = new Set(["windows-store", "google-play", "apk", "ios-binary", "android-binary"]);

/** Why Checks' runs (`gh run list --json status,conclusion,url`) don't show `commit` green, or null when one passed. */
export function ciProblem(runs, commit) {
  if (runs.some((run) => run.status === "completed" && run.conclusion === "success")) return null;
  const running = runs.find((run) => run.status !== "completed");
  if (running) return `Checks is still running on ${commit} (${running.url}): train once it passed`;
  if (runs.length === 0) return `Checks never ran on ${commit}: only a commit pushed to main gets a run`;
  return `Checks failed on ${commit} (${runs[0].url}, ${runs[0].conclusion}): fix main first, then train its new head`;
}

/**
 * Why `version` can't be the next unified release (`ledger` as read; `commit` may resume its own partial train), or null.
 * Every distinct trained commit needs a version strictly higher than every build, Store package or APK of any other commit.
 */
export function versionProblem(version, ledger, commit) {
  const highest = ledger
    .filter((entry) => VERSIONED_CHANNELS.has(entry.channel) && (!commit || entry.commit !== commit))
    .map((entry) => entry.version)
    .sort(compareVersions)
    .at(-1);
  if (highest === undefined || compareVersions(version, highest) > 0) return null;
  return (
    `version ${version} isn't higher than ${highest}, already built or released for another commit in the ledger: ` +
    "every unified release needs a higher `version` in apps/mobile/app.config.ts across all platforms. " +
    "Raise it, land it on main and train that commit."
  );
}

/** `release.sh fingerprint`'s lines: per platform its runtime and how its fingerprint stands to the build's. */
export function parseFingerprints(text) {
  const found = {};
  for (const line of text.split(/\r?\n/)) {
    const match = /^(ios|android): runtime (\S+), fingerprint (\S+) \((.*)\)$/.exec(line.trim());
    if (match) found[match[1]] = { runtime: match[2], fingerprint: match[3], state: match[4] };
  }
  return found;
}

/**
 * Why `commit`'s native code can't be built on its declared runtimes; [] when each runtime either matches its recorded build or
 * has no build yet (a new runtime that `train` will build).
 */
export function fingerprintProblems(found) {
  const problems = [];
  for (const platform of ["ios", "android"]) {
    const name = platform === "ios" ? "iOS" : "Android";
    const key = platform === "ios" ? "RUNTIME_VERSION" : "android.runtimeVersion";
    const line = found[platform];
    if (!line) problems.push(`${name}: release.sh fingerprint printed no line for it`);
    else if (line.state === "the build's" || line.state === "no build recorded") continue;
    else if (line.state === "the record has no fingerprint of this platform") {
      problems.push(
        `${name}: runtime ${line.runtime}'s record is from before the fingerprints were per platform: add fingerprints.${platform} ` +
          "as docs/device-setup.md › Runtime versions says (no new build), then train",
      );
    } else {
      problems.push(
        `${name}: native code changed since runtime ${line.runtime}'s build (${line.state}): raise ${key} in apps/mobile/app.config.ts, ` +
          "land it and train that commit",
      );
    }
  }
  return problems;
}

/** The APK or AAB file in `artifacts/android/` matching `(versionCode, commit)`, or undefined. */
function findAndroidFile(recordsDir, versionCode, commit, ext) {
  const dir = join(dirname(recordsDir), "android");
  if (!existsSync(dir)) return undefined;
  const prefix = `studium-autopilot-${versionCode}-`;
  const candidates = readdirSync(dir).filter((file) => file.startsWith(prefix) && file.endsWith(ext));
  const exact = candidates.find((file) => {
    const suffix = file.slice(prefix.length, -ext.length);
    return /^[0-9a-f]{7,40}$/.test(suffix) && commit.startsWith(suffix);
  });
  const name = exact ?? candidates.find((file) => !/^[0-9a-f]{7,40}$/.test(file.slice(prefix.length, -ext.length)));
  return name && join(dir, name);
}

/** Artifacts already built for this exact `(commit, version)` so a resumed train reuses them instead of rebuilding. */
export function existingArtifacts({ recordsDir, commit, version, ledger }) {
  const ios = latest(ledger, "ios-binary", (entry) => entry.commit === commit && entry.version === version);
  const androidLine = latest(ledger, "android-binary", (entry) => entry.commit === commit && entry.version === version);
  const aabFile = androidLine && findAndroidFile(recordsDir, androidLine.versionCode, commit, ".aab");
  const apkFile = androidLine && findAndroidFile(recordsDir, androidLine.versionCode, commit, ".apk");
  const android =
    androidLine && aabFile
      ? { versionCode: Number(androidLine.versionCode), runtime: androidLine.runtime, aabFile, apkFile }
      : undefined;
  const winLine = latest(ledger, "windows-store", (entry) => entry.commit === commit && entry.version === version);
  const winPath = winLine && join(dirname(recordsDir), "desktop", winLine.file);
  const windows = winLine && existsSync(winPath) ? { file: winLine.file, appx: winPath } : undefined;
  return { ios: ios && { build: ios.build, runtime: ios.runtime }, android, windows };
}

/** Philip's two-phase checklist: test on Philip's TestFlight first, then promote all three platforms together. */
export function checklist({
  version,
  commit,
  iosBuild,
  appx,
  sha256,
  ledger,
  android,
  aabFile,
  aabSha256,
  apkFile,
  apkSha256,
  dryRun,
}) {
  const send = dryRun ? " (dry run: a real train would ask for this)" : "";
  const buildLabel = iosBuild ? `build ${iosBuild}` : "the new TestFlight build";
  const lines = [
    `1. Test ${version} first (Philip only):`,
    `[ ] TestFlight: install and test ${version} (${buildLabel}) on iPhone/iPad before releasing to anyone else.${send}`,
    "",
    `2. Promote ${version} to all platforms together once tested:`,
    `[ ] App Store Connect: submit ${buildLabel} (${version}) for App Store release.${send}`,
  ];
  const storeDone = latest(
    ledger,
    "windows-store",
    (entry) => entry.step === "submitted" && entry.commit === commit && entry.version === version,
  );
  if (!storeDone) {
    lines.push(`[ ] Partner Center: upload ${appx} in a new submission of Studium Autopilot${send}`);
    lines.push(`    sha256 ${sha256}; certification takes up to 3 days.`);
    lines.push(`    Afterwards: scripts/release.sh record windows-store ${basename(appx)}`);
  }
  const playDone =
    android &&
    latest(
      ledger,
      "google-play",
      (entry) => entry.track === "production" && Number(entry.versionCode) === Number(android.versionCode),
    );
  if (!playDone) {
    if (android) {
      lines.push(
        `[ ] Google Play Console: upload ${aabFile ?? `artifacts/android/studium-autopilot-${android.versionCode}-*.aab`} (versionCode ${android.versionCode})${send}`,
      );
      if (aabSha256) lines.push(`    sha256 ${aabSha256}`);
      lines.push(
        `    Afterwards: scripts/release.sh record google-play ${android.versionCode} production  (or internal / closed)`,
      );
      if (apkFile) {
        lines.push(`    Optional direct APK fallback: ${apkFile}${apkSha256 ? ` (sha256 ${apkSha256})` : ""}`);
      }
    } else {
      lines.push(`[ ] Google Play Console: upload the ${version} AAB once built${send}`);
      lines.push("    Afterwards: scripts/release.sh record google-play <versionCode> production");
    }
  }
  lines.push("");
  lines.push(
    `Note: no OTA update was published. Once ${version} is live in the App Store, freeze any older iOS runtime that no longer gets updates (docs/device-setup.md › Frozen runtimes).`,
  );
  return lines;
}

const sh = (command, args) =>
  execFileSync(command, args, { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
const factsAt = (commit) => configFacts(sh("git", ["show", `${commit}:apps/mobile/app.config.ts`]));
const refuse = (lines) => {
  for (const line of lines) console.error(`train: ${line}`);
  process.exit(1);
};

function preflight(recordsDir, commit, runsFile) {
  try {
    sh("git", ["merge-base", "--is-ancestor", commit, "origin/main"]);
  } catch {
    refuse([
      `${commit} isn't on origin/main: a train ships only a commit of main (git fetch, then a commit of origin/main)`,
    ]);
  }
  console.log(`ok: ${commit.slice(0, 9)} is on origin/main`);
  const runs = JSON.parse(readFileSync(runsFile, "utf8"));
  const ci = ciProblem(runs, commit.slice(0, 9));
  if (ci) refuse([ci]);
  console.log(`ok: Checks passed on ${commit.slice(0, 9)}`);
  const { version } = factsAt(commit);
  const ledger = readLedger(recordsDir);
  const wrong = versionProblem(version, ledger, commit);
  if (wrong) refuse([wrong]);
  const prior = ledger.some((entry) => VERSIONED_CHANNELS.has(entry.channel) && entry.commit !== commit);
  console.log(`ok: version ${version}${prior ? " is higher than every earlier release in the ledger" : ""}`);
  if (!ledger.some((entry) => entry.channel === "windows-store")) {
    console.log(
      "    the ledger has no Store package: one submitted without the train is recorded with `release.sh record windows-store <appx>`",
    );
  }
}

function plan(recordsDir, commit) {
  const facts = factsAt(commit);
  const found = existingArtifacts({ recordsDir, commit, version: facts.version, ledger: readLedger(recordsDir) });
  for (const [key, value] of [
    ["version", facts.version ?? ""],
    ["ios_runtime", facts.ios ?? ""],
    ["android_runtime", facts.android ?? ""],
    ["ios_built", found.ios?.build ?? ""],
    ["android_built", found.android ? String(found.android.versionCode) : ""],
    ["windows_built", found.windows?.file ?? ""],
  ]) {
    console.log(`${key}=${value}`);
  }
}

/** The current Android runtime's build (`{ versionCode, commit }`) from the records, or undefined. */
const androidBuild = (recordsDir, runtime) =>
  readRecords(recordsDir).find(({ name }) => name === `runtime-${runtime}.json`)?.record.builds?.android;

function main([command, ...args]) {
  if (command === "preflight" && args.length === 3) return preflight(...args);
  if (command === "plan" && args.length === 2) return plan(...args);
  if (command === "fingerprints" && args.length === 2) {
    const problems = fingerprintProblems(parseFingerprints(readFileSync(args[0], "utf8")));
    if (problems.length > 0) refuse(problems);
    return console.log("ok: both platforms' native code fits their runtime (matching build or new runtime)");
  }
  if (command === "package" && args.length === 3) {
    const [recordsDir, commit, appx] = args;
    const entry = {
      channel: "windows-store",
      step: "package",
      version: factsAt(commit).version,
      commit,
      file: basename(appx),
      sha256: fileSha256(appx),
    };
    return console.log(JSON.stringify(appendEntry(recordsDir, entry)));
  }
  if (command === "checklist" && (args.length === 3 || (args.length === 4 && args[3] === "--dry-run"))) {
    const [recordsDir, commit, appx] = args;
    const facts = factsAt(commit);
    const ledger = readLedger(recordsDir);
    const found = existingArtifacts({ recordsDir, commit, version: facts.version, ledger });
    const recordAndroid = facts.android && androidBuild(recordsDir, facts.android);
    const android = found.android ?? (recordAndroid && recordAndroid.commit === commit ? recordAndroid : undefined);
    const aabFile =
      found.android?.aabFile ?? (android && findAndroidFile(recordsDir, android.versionCode, commit, ".aab"));
    const apkFile =
      found.android?.apkFile ?? (android && findAndroidFile(recordsDir, android.versionCode, commit, ".apk"));
    const lines = checklist({
      version: facts.version,
      commit,
      iosBuild: found.ios?.build,
      appx,
      sha256: fileSha256(appx),
      ledger,
      android,
      aabFile,
      aabSha256: aabFile && existsSync(aabFile) ? fileSha256(aabFile) : undefined,
      apkFile,
      apkSha256: apkFile && existsSync(apkFile) ? fileSha256(apkFile) : undefined,
      dryRun: args[3] === "--dry-run",
    });
    return console.log(lines.join("\n"));
  }
  console.error(
    "usage: node scripts/release-train.mjs preflight <records dir> <commit> <runs> | plan <records dir> <commit> | fingerprints <file> <commit> | package <records dir> <commit> <appx> | checklist <records dir> <commit> <appx> [--dry-run]",
  );
  process.exit(2);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main(process.argv.slice(2));
