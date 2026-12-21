#!/usr/bin/env node
/**
 * The native fingerprint of one platform: what `scripts/release.sh` records per build and compares before an update, and the key
 * `scripts/mac-build-sim.sh` keeps the simulator's native part under. Each platform has its own, because an update reaches only
 * that platform's binaries; `apps/mobile/fingerprint.config.js` keeps what only Android's build reads out of the iOS one.
 *
 *   node scripts/fingerprint.mjs <ios|android|combined> [<project folder>]    (default: apps/mobile of this checkout)
 *
 * Prints the hash. Fails when the folder's `fingerprint.config.js` throws or wasn't applied: @expo/fingerprint hashes without a
 * config file that throws while loading, and says nothing. `combined` is the hash of both platforms a record from before the
 * per-platform fingerprints holds (its `fingerprint`): the same run reproducing it shows that its iOS fingerprint is the build's.
 */
import { createRequire } from "node:module";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

export const PLATFORMS = ["ios", "android"];
const KINDS = [...PLATFORMS, "combined"];
const MARK = Symbol.for("studium-autopilot.fingerprint");

/** The fingerprint of `projectRoot` (the Expo project, with its own `fingerprint.config.js`) for `platform`. */
export async function platformFingerprint(projectRoot, platform) {
  if (!PLATFORMS.includes(platform)) throw new Error(`platform must be ios or android, not "${platform}"`);
  const before = process.env.SA_FINGERPRINT_PLATFORM;
  if (before !== undefined && before !== platform) {
    throw new Error(`SA_FINGERPRINT_PLATFORM is "${before}", but the ${platform} fingerprint was asked for`);
  }
  // The project's own @expo/fingerprint: an exported commit hashes with the version its lockfile installed.
  const require = createRequire(join(projectRoot, "package.json"));
  process.env.SA_FINGERPRINT_PLATFORM = platform;
  try {
    // Loaded here first, so a config that throws throws here instead of being skipped by @expo/fingerprint.
    require(join(projectRoot, "fingerprint.config.js"));
    const { createFingerprintAsync } = require("@expo/fingerprint");
    delete globalThis[MARK];
    const { hash } = await createFingerprintAsync(projectRoot, { platforms: [platform], silent: true });
    if (globalThis[MARK] !== platform) {
      throw new Error(`${join(projectRoot, "fingerprint.config.js")} wasn't applied to the ${platform} fingerprint`);
    }
    return hash;
  } finally {
    delete globalThis[MARK];
    if (before === undefined) delete process.env.SA_FINGERPRINT_PLATFORM;
  }
}

/**
 * The fingerprint of both platforms with SA_FINGERPRINT_PLATFORM unset, as `release.sh` computed it before the per-platform
 * records (`@expo/fingerprint` without `--platform`, the config applying nothing).
 */
export async function combinedFingerprint(projectRoot) {
  if (process.env.SA_FINGERPRINT_PLATFORM !== undefined) {
    throw new Error(
      `SA_FINGERPRINT_PLATFORM is "${process.env.SA_FINGERPRINT_PLATFORM}", but the combined fingerprint was asked for`,
    );
  }
  const require = createRequire(join(projectRoot, "package.json"));
  require(join(projectRoot, "fingerprint.config.js"));
  const { createFingerprintAsync } = require("@expo/fingerprint");
  return (await createFingerprintAsync(projectRoot, { silent: true })).hash;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [platform, folder, extra] = process.argv.slice(2);
  if (!KINDS.includes(platform) || extra !== undefined) {
    console.error("usage: node scripts/fingerprint.mjs <ios|android|combined> [<project folder>]");
    process.exit(2);
  }
  const projectRoot = resolve(folder ?? fileURLToPath(new URL("../apps/mobile", import.meta.url)));
  try {
    console.log(
      await (platform === "combined" ? combinedFingerprint(projectRoot) : platformFingerprint(projectRoot, platform)),
    );
  } catch (error) {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  }
}
