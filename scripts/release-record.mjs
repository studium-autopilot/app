#!/usr/bin/env node
/**
 * Records in the release ledger (`release-ledger.mjs`) what only Philip does by hand (`release.sh record`, docs/release.md):
 *
 *   node scripts/release-record.mjs <records dir> windows-store <appx>         a package uploaded in Partner Center
 *   node scripts/release-record.mjs <records dir> apk <versionCode> <url>      the universal APK published for download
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
import { appendEntry, fileSha256 as sha256 } from "./release-ledger.mjs";
import { readRecords } from "./release-sources.mjs";

const git = (...args) => execFileSync("git", args, { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
const fullCommit = (short) => git("rev-parse", "--verify", `${short}^{commit}`);

/** The ledger line of a Store package uploaded: `file` its path or its name in `artifacts/desktop/`. */
export function storeEntry(recordsDir, file, resolve = fullCommit) {
  const path = existsSync(file) ? file : join(dirname(recordsDir), "desktop", basename(file));
  if (!existsSync(path)) throw new Error(`no package ${file}, nor in ${dirname(path)}`);
  const match = /^Studium-Autopilot-([0-9]+\.[0-9]+\.[0-9]+)-([0-9a-f]{7,40})\.appx$/.exec(basename(path));
  if (!match) throw new Error(`${basename(path)} isn't named as dist:store names a package (Studium-Autopilot-<version>-<commit>.appx)`);
  return { channel: "windows-store", step: "submitted", version: match[1], commit: resolve(match[2]), file: basename(path), sha256: sha256(path) };
}

/** The ledger line of the APK of Android build `versionCode`, published at `url`. */
export function apkEntry(recordsDir, versionCode, url, versionAt = (commit) => appVersion(git("show", `${commit}:apps/mobile/app.config.ts`))) {
  const build = readRecords(recordsDir)
    .map(({ record }) => record.builds?.android)
    .find((android) => android && Number(android.versionCode) === Number(versionCode));
  if (!build) throw new Error(`no Android build with versionCode ${versionCode} in ${recordsDir}`);
  const apks = join(dirname(recordsDir), "android");
  const name = existsSync(apks) ? readdirSync(apks).find((file) => file.startsWith(`studium-autopilot-${versionCode}-`) && file.endsWith(".apk")) : undefined;
  if (!name) throw new Error(`no ${apks}/studium-autopilot-${versionCode}-*.apk: the ledger keeps the sha256 of the file published`);
  return { channel: "apk", version: versionAt(build.commit), commit: build.commit, versionCode: String(versionCode), url, sha256: sha256(join(apks, name)) };
}

function main([recordsDir, what, ...args]) {
  let entry;
  if (recordsDir && what === "windows-store" && args.length === 1) entry = storeEntry(recordsDir, args[0]);
  else if (recordsDir && what === "apk" && args.length === 2) entry = apkEntry(recordsDir, args[0], args[1]);
  else {
    console.error("usage: node scripts/release-record.mjs <records dir> windows-store <appx> | apk <versionCode> <url>");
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
