#!/usr/bin/env node
/**
 * Whether a build of `runtime` may go up (`scripts/release.sh build` asks before it builds). TestFlight gives every tester the
 * build with the highest number, and EAS numbers each build one higher than the last; Google Play gives every device the highest
 * versionCode. So a build of an older runtime than one already built goes over it on every device and takes away what the newer
 * runtime added: on 24.11.2026 build 6 (runtime 4, from main before the decks landed) replaced 1.0.0 (5) on Philip's iPad, and a
 * deck his assistant sent waited there unseen. Refused unless the caller says `--older-runtime`, which only a store fix of an
 * older line needs.
 *
 *   node scripts/build-order.mjs <records folder> <ios|android> <runtime> [--older-runtime]
 *
 * The records are `artifacts/builds` of the main checkout (`release.sh` writes one per build): `runtime-<n>.json` for iOS's
 * runtimes, `runtime-a<n>.json` for Android's, each with the fingerprint of the platform it was built for; only that platform's
 * count. Exit 0 when the build may go, else exit 1 with the reason. For iOS it prints nothing; for Android it prints the build's
 * versionCode, one higher than every Android build recorded (`builds.android.versionCode`): Play refuses an upload whose
 * versionCode isn't higher than every one it has, and nothing but the records knows which it has.
 */
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

/**
 * The platforms a record was built for: its `fingerprints`' keys. A record from before fingerprints were per platform has one
 * `fingerprint` of both platforms' native code, and every build then was an iOS build.
 */
function recordPlatforms(record) {
  if (record.fingerprints != null) return Object.keys(record.fingerprints);
  return typeof record.fingerprint === "string" ? ["ios"] : [];
}

/** A platform's runtimes: iOS's are whole numbers, Android's `a<number>` (plugins/android/withUpdateUrl.js), compared by it. */
const RUNTIME = { ios: /^([0-9]+)$/, android: /^a([0-9]+)$/ };

/** The runtimes built so far for `platform`, as numbers, from the record files' names and contents (`{ name, record }`). */
export function builtRuntimes(files, platform) {
  return files.flatMap(({ name, record }) => {
    const match = /^runtime-(.*)\.json$/.exec(name)?.[1].match(RUNTIME[platform]);
    return match && recordPlatforms(record).includes(platform) ? [Number(match[1])] : [];
  });
}

/**
 * The versionCode of the next Android build: one higher than every Android build in the records, 1 for the first. Throws for an
 * Android build recorded without a whole versionCode: then the number Play has is unknown.
 */
export function nextVersionCode(files) {
  const codes = files.flatMap(({ name, record }) => {
    const build = record.builds?.android;
    if (build === undefined) return [];
    if (!Number.isInteger(build.versionCode) || build.versionCode < 1) {
      throw new Error(
        `${name} has an Android build without a versionCode, so the next one can't be known to be higher`,
      );
    }
    return [build.versionCode];
  });
  return Math.max(0, ...codes) + 1;
}

/** The record files in `folder`, parsed; none when it doesn't exist yet. */
function readRecords(folder) {
  let names = [];
  try {
    names = readdirSync(folder);
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
  }
  return names
    .filter((name) => /^runtime-.*\.json$/.test(name))
    .map((name) => ({ name, record: JSON.parse(readFileSync(join(folder, name), "utf8")) }));
}

/** Null when a build of `runtime` may go, else why not. */
export function buildOrderProblem(runtime, built, olderRuntime = false, platform = "ios") {
  const number = RUNTIME[platform].exec(runtime)?.[1];
  if (number === undefined) {
    const form = platform === "ios" ? "a whole number" : "a<number>";
    return `runtimeVersion "${runtime}" isn't ${form}, so the build order can't be checked`;
  }
  const newestNumber = Math.max(-1, ...built);
  if (Number(number) >= newestNumber || olderRuntime) return null;
  const newest = platform === "ios" ? `${newestNumber}` : `a${newestNumber}`;
  if (platform === "android") {
    return (
      `runtime ${runtime} is older than runtime ${newest}, which an Android build already has. Google Play gives every device the ` +
      `highest versionCode, and this build's is higher, so it would replace runtime ${newest} on their devices and take away what it ` +
      `added. Build a commit of runtime ${newest} or later. Only a Play fix of an older line passes --older-runtime.`
    );
  }
  return (
    `runtime ${runtime} is older than runtime ${newest}, which TestFlight already has. TestFlight gives every tester the highest ` +
    `build number, so this build would replace runtime ${newest} on their devices and take away what it added (24.11.2026: build 6, ` +
    `runtime 4, replaced 1.0.0 (5) and its sent decks). Build a commit of runtime ${newest} or later. Only an App Store fix of an ` +
    `older line passes --older-runtime, and then turn off automatic updates in TestFlight on the devices that test runtime ${newest}.`
  );
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [folder, platform, runtime, flag] = process.argv.slice(2);
  const platforms = ["ios", "android"];
  if (
    !folder ||
    !platforms.includes(platform) ||
    runtime === undefined ||
    (flag !== undefined && flag !== "--older-runtime")
  ) {
    console.error("usage: node scripts/build-order.mjs <records folder> <ios|android> <runtime> [--older-runtime]");
    process.exit(2);
  }
  const files = readRecords(folder);
  const problem = buildOrderProblem(runtime, builtRuntimes(files, platform), flag === "--older-runtime", platform);
  if (problem) {
    console.error(problem);
    process.exit(1);
  }
  if (platform === "android") {
    try {
      console.log(nextVersionCode(files));
    } catch (error) {
      console.error(error.message);
      process.exit(1);
    }
  }
}
