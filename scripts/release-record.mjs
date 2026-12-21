#!/usr/bin/env node
/**
 * Records in the release ledger (`release-ledger.mjs`) what only Philip does by hand (`release.sh record`, docs/release.md):
 *
 *   node scripts/release-record.mjs <records dir> windows-store <appx>                        a package uploaded in Partner Center
 *   node scripts/release-record.mjs <records dir> google-play <versionCode> [track]           the AAB uploaded to Google Play (default: production)
 *   node scripts/release-record.mjs <records dir> apk <versionCode> <url>                     the universal APK published for download
 *
 * The version, commit and sha256 come from the files and the repo, never typed: the package's name says its version and commit
 * (`Studium-Autopilot-<version>-<commit>.appx`, as `dist:store` names it; a bare name is looked up in `artifacts/desktop/`), and an
 * APK's commit is its build record's (`builds.android` with that versionCode), its file `artifacts/android/studium-autopilot-<code>-*.apk`.
 * Run from the repo: git resolves the commits.
 */
import { execFileSync } from "node:child_process";
import { existsSync, readdirSync } from "node:fs";
import { basename, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { appVersion } from "../apps/desktop/scripts/installer.mjs";
import { appendEntry, fileSha256 as sha256, latest, readLedger } from "./release-ledger.mjs";
import { readRecords } from "./release-sources.mjs";

const git = (...args) => execFileSync("git", args, { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
const fullCommit = (short) => git("rev-parse", "--verify", `${short}^{commit}`);

/** The ledger line of a Store package uploaded: `file` its path or its name in `artifacts/desktop/`. */
export function storeEntry(recordsDir, file, resolve = fullCommit) {
  const path = existsSync(file) ? file : join(dirname(recordsDir), "desktop", basename(file));
  if (!existsSync(path)) throw new Error(`no package ${file}, nor in ${dirname(path)}`);
  const match = /^Studium-Autopilot-([0-9]+\.[0-9]+\.[0-9]+)-([0-9a-f]{7,40})\.appx$/.exec(basename(path));
  if (!match)
    throw new Error(
      `${basename(path)} isn't named as dist:store names a package (Studium-Autopilot-<version>-<commit>.appx)`,
    );
  return {
    channel: "windows-store",
    step: "submitted",
    version: match[1],
    commit: resolve(match[2]),
    file: basename(path),
    sha256: sha256(path),
  };
}

function matchAndroidFile(dir, versionCode, commit, ext) {
  if (!existsSync(dir)) return undefined;
  const prefix = `studium-autopilot-${versionCode}-`;
  const candidates = readdirSync(dir).filter((file) => file.startsWith(prefix) && file.endsWith(ext));
  const exact = candidates.find((file) => {
    const suffix = file.slice(prefix.length, -ext.length);
    return /^[0-9a-f]{7,40}$/.test(suffix) && commit.startsWith(suffix);
  });
  if (exact) return exact;
  return candidates.find((file) => !/^[0-9a-f]{7,40}$/.test(file.slice(prefix.length, -ext.length)));
}

function findAndroidArtifact(recordsDir, versionCode, ext) {
  const fromLedger = latest(
    readLedger(recordsDir),
    "android-binary",
    (entry) => Number(entry.versionCode) === Number(versionCode),
  );
  const fromRecord = readRecords(recordsDir)
    .map(({ record }) => record.builds?.android)
    .find((android) => android && Number(android.versionCode) === Number(versionCode));
  const build = fromLedger ?? fromRecord;
  if (!build) throw new Error(`no Android build with versionCode ${versionCode} in ${recordsDir}`);
  const dir = join(dirname(recordsDir), "android");
  const name = matchAndroidFile(dir, versionCode, build.commit, ext);
  if (!name)
    throw new Error(
      `no ${dir}/studium-autopilot-${versionCode}-${build.commit.slice(0, 9)}*${ext}: the ledger keeps the sha256 of the file published`,
    );
  return { build, path: join(dir, name) };
}

/** The ledger line of the AAB of Android build `versionCode`, uploaded to Google Play `track` (default `production`). */
export function playEntry(
  recordsDir,
  versionCode,
  track = "production",
  versionAt = (commit) => appVersion(git("show", `${commit}:apps/mobile/app.config.ts`)),
) {
  const { build, path } = findAndroidArtifact(recordsDir, versionCode, ".aab");
  return {
    channel: "google-play",
    version: versionAt(build.commit),
    commit: build.commit,
    versionCode: String(versionCode),
    track,
    sha256: sha256(path),
  };
}

/** The ledger line of the APK of Android build `versionCode`, published at `url`. */
export function apkEntry(
  recordsDir,
  versionCode,
  url,
  versionAt = (commit) => appVersion(git("show", `${commit}:apps/mobile/app.config.ts`)),
) {
  const { build, path } = findAndroidArtifact(recordsDir, versionCode, ".apk");
  return {
    channel: "apk",
    version: versionAt(build.commit),
    commit: build.commit,
    versionCode: String(versionCode),
    url,
    sha256: sha256(path),
  };
}

function main([recordsDir, what, ...args]) {
  let entry;
  if (recordsDir && what === "windows-store" && args.length === 1) entry = storeEntry(recordsDir, args[0]);
  else if (recordsDir && what === "google-play" && (args.length === 1 || args.length === 2))
    entry = playEntry(recordsDir, args[0], args[1] ?? "production");
  else if (recordsDir && what === "apk" && args.length === 2) entry = apkEntry(recordsDir, args[0], args[1]);
  else {
    console.error(
      "usage: node scripts/release-record.mjs <records dir> windows-store <appx> | google-play <versionCode> [internal|closed|production] | apk <versionCode> <url>",
    );
    process.exit(2);
  }
  console.log(`recorded: ${JSON.stringify(appendEntry(recordsDir, entry))}`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  try {
    main(process.argv.slice(2));
  } catch (error) {
    console.error(error.message);
    process.exit(1);
  }
}
