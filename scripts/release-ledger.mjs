#!/usr/bin/env node
/**
 * The release ledger: one JSON line per publish on a channel whose live state no script can read (docs/release.md › The
 * ledger). It sits beside the build records, `releases.jsonl` in the main checkout's `artifacts/builds` (outside git), and only
 * this module writes it: `release.sh update` after a passing check, `release.sh build`, `release.sh train` and `release.sh record`
 * call it. Never edit it by hand; a wrong line is corrected by a later one, since readers take the newest.
 *
 *   node scripts/release-ledger.mjs <records dir> add <channel> <field>=<value>...   appends one line, prints it
 *   node scripts/release-ledger.mjs <records dir> list                              prints every line, oldest first
 *
 * Every line has `channel`, `version` (the app's x.y.z), `commit` (a full commit id) and `at` (when it was written, added here),
 * and the fields its channel names below, no others. A line that doesn't fit is refused before anything is written.
 */
import { createHash } from "node:crypto";
import { appendFileSync, existsSync, mkdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

export const LEDGER_FILE = "releases.jsonl";

/** Per channel, its own fields: each required, with the shape its value must have. */
const RUNTIME_IOS = /^[0-9]+$/;
const RUNTIME_ANDROID = /^a[0-9]+$/;
const RUNTIME_WINDOWS = /^w[0-9]+\.[0-9]+\.[0-9]+$/;
const COUNT = /^[1-9][0-9]*$/;
const SHA256 = /^[0-9a-f]{64}$/;
export const CHANNELS = {
  /** An over-the-air update `release.sh update` published and checked. */
  "ios-ota": { runtime: RUNTIME_IOS, updateId: /^[0-9a-f-]{36}$/ },
  "android-ota": { runtime: RUNTIME_ANDROID, updateId: /^[0-9a-f-]{36}$/ },
  /** An urgent fix of the Windows app's page, for the one version its runtime names. */
  "windows-ota": { runtime: RUNTIME_WINDOWS, updateId: /^[0-9a-f-]{36}$/ },
  /** A TestFlight build Apple took, with the build number App Store Connect shows. */
  "ios-binary": { runtime: RUNTIME_IOS, build: COUNT },
  /** An Android release `release.sh build --platform android` made; uploads nothing. */
  "android-binary": { runtime: RUNTIME_ANDROID, versionCode: COUNT },
  /** The Store package: `package` when the train built it for submission, `submitted` once Philip uploaded it. */
  "windows-store": {
    step: /^(package|submitted)$/,
    file: /^Studium-Autopilot-[0-9.]+-[0-9a-f]+\.appx$/,
    sha256: SHA256,
  },
  /** An AAB uploaded to Google Play Console (`internal`, `closed`, or `production` track). */
  "google-play": { versionCode: COUNT, track: /^(internal|closed|production)$/, sha256: SHA256 },
  /** The universal APK published for download, and where (legacy/fallback beside Google Play). */
  apk: { versionCode: COUNT, url: /^https:\/\/\S+$/, sha256: SHA256 },
};
const COMMON = { version: /^[0-9]+\.[0-9]+\.[0-9]+$/, commit: /^[0-9a-f]{40}$/ };

/** The sha256 of a file, in hex, as the ledger keeps it for a package or an APK. */
export const fileSha256 = (path) => createHash("sha256").update(readFileSync(path)).digest("hex");

/** Why `entry` can't go into the ledger, or null. */
export function entryProblem(entry) {
  const own = CHANNELS[entry.channel];
  if (!own) return `channel must be one of ${Object.keys(CHANNELS).join(", ")}, not "${entry.channel}"`;
  const fields = { ...COMMON, ...own };
  for (const [name, shape] of Object.entries(fields)) {
    const value = entry[name];
    if (value === undefined) return `${entry.channel} needs ${name}`;
    if (!shape.test(String(value))) return `${name} "${value}" isn't one of ${entry.channel}'s`;
  }
  const extra = Object.keys(entry).filter((name) => name !== "channel" && name !== "at" && !(name in fields));
  if (extra.length > 0) return `${entry.channel} has no field ${extra.join(", ")}`;
  return null;
}

/** Appends `entry` with `at` (an ISO time, now by default); throws without writing when it doesn't fit. Returns the line's object. */
export function appendEntry(dir, entry, at = new Date().toISOString()) {
  const problem = entryProblem(entry);
  if (problem) throw new Error(`release ledger: ${problem}`);
  const line = {
    channel: entry.channel,
    at,
    ...Object.fromEntries(Object.entries(entry).filter(([name]) => name !== "channel" && name !== "at")),
  };
  mkdirSync(dir, { recursive: true });
  appendFileSync(join(dir, LEDGER_FILE), `${JSON.stringify(line)}\n`);
  return line;
}

/** Every line of the ledger in `dir`, oldest first; none when there is no ledger yet. Throws naming a line that isn't one. */
export function readLedger(dir) {
  const file = join(dir, LEDGER_FILE);
  if (!existsSync(file)) return [];
  return readFileSync(file, "utf8")
    .split(/\r?\n/)
    .flatMap((text, index) => {
      if (!text.trim()) return [];
      let entry;
      try {
        entry = JSON.parse(text);
      } catch {
        throw new Error(`${file}:${index + 1} isn't JSON`);
      }
      const problem = entryProblem(entry);
      if (problem) throw new Error(`${file}:${index + 1}: ${problem}`);
      return [entry];
    });
}

/** The newest line of `channel` that `match` (a predicate) accepts, or undefined. */
export function latest(entries, channel, match = () => true) {
  return entries.filter((entry) => entry.channel === channel && match(entry)).at(-1);
}

function main([dir, command, channel, ...pairs]) {
  if (dir && command === "list") {
    for (const entry of readLedger(dir)) console.log(JSON.stringify(entry));
    return;
  }
  if (!dir || command !== "add" || !channel) {
    console.error("usage: node scripts/release-ledger.mjs <records dir> add <channel> <field>=<value>... | list");
    process.exit(2);
  }
  const entry = { channel };
  for (const pair of pairs) {
    const at = pair.indexOf("=");
    if (at < 1) throw new Error(`release ledger: "${pair}" isn't <field>=<value>`);
    entry[pair.slice(0, at)] = pair.slice(at + 1);
  }
  console.log(JSON.stringify(appendEntry(dir, entry)));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main(process.argv.slice(2));
