#!/usr/bin/env node
/**
 * Refuses an update for a frozen runtime (`release.sh update`, docs/device-setup.md › Frozen runtimes):
 *
 *   node scripts/frozen-runtime.mjs <record file> <ios|android>
 *
 * A runtime's binaries are frozen once they got their last update: its record (`artifacts/builds/runtime-<n>.json` of the main
 * checkout) then holds `"frozen": { "<platform>": true }`. Exit 1 with the reason for a frozen platform; 0 otherwise, also without a
 * record. Its release branch still matches their fingerprint, so without this mark nothing would stop a branch made anew from main.
 */
import { readFileSync } from "node:fs";
import { basename } from "node:path";
import { fileURLToPath } from "node:url";

/** Why `platform`'s update must not go to the runtime of `record` (named by its `file`), or null when it may. */
export function frozenRefusal(record, platform, file) {
  if (record?.frozen?.[platform] !== true) return null;
  const runtime = basename(file).replace(/^runtime-(.*)\.json$/, "$1");
  return (
    `runtime ${runtime}'s ${platform} binaries are frozen (frozen.${platform} in ${basename(file)}): they got their last update ` +
    "and get no more (docs/device-setup.md › Frozen runtimes)"
  );
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [file, platform, extra] = process.argv.slice(2);
  if (!file || !["ios", "android"].includes(platform) || extra !== undefined) {
    console.error("usage: node scripts/frozen-runtime.mjs <record file> <ios|android>");
    process.exit(2);
  }
  let record;
  try {
    record = JSON.parse(readFileSync(file, "utf8"));
  } catch (error) {
    if (error.code !== "ENOENT") {
      console.error(`${basename(file)}: ${error instanceof Error ? error.message : error}`);
      process.exit(1);
    }
  }
  const refusal = frozenRefusal(record, platform, file);
  if (refusal) {
    console.error(refusal);
    process.exit(1);
  }
}
