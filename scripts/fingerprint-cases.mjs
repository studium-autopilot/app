#!/usr/bin/env node
/**
 * The cases of `fingerprint.test.mjs`, in a process of their own: they swap two modules of @expo/fingerprint in Node's module
 * cache, which must happen before it loads and must not reach other tests. The project is the real one; each case changes the
 * Expo config @expo/fingerprint loaded from `app.config.ts` the way an Android-only edit would, without writing app.config.ts.
 *
 *   node scripts/fingerprint-cases.mjs <project folder> <ios|android|unset> <Android-only plugin file, relative to the project>
 *
 * Prints JSON. For ios and android: `{ <change>: hash }` through `scripts/fingerprint.mjs`; for android also `copied`, the Android
 * and iOS hash with a stand-in file in `plugins/android/notifications/`, the folder `withLockScreenNotifications.js` copies into
 * the native project (only this mode writes it: no other mode's hash may see it). For unset (SA_FINGERPRINT_PLATFORM
 * not set, as eas-cli or `npx @expo/fingerprint` run it): `{ withConfig, withoutConfig }`, each `{ <change>: hash }` of both
 * platforms, with the project's `fingerprint.config.js` and without it; `iosWithoutConfig`, the iOS hash without it per change
 * and for the project stripped of the Android-only parts it has (`stripped`);
 * and `badValue`, the error a value other than ios or android gives.
 */
import { rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";
import { combinedFingerprint, platformFingerprint } from "./fingerprint.mjs";

/** Each Android-only edit a unit of the Android port makes; `none` is the project as it is. */
const CHANGES =["none", "androidBlock", "pluginOption", "secureStoreOption", "pluginEntry", "pluginFile", "localPlugin"];

const [projectRoot, mode, pluginFile] = process.argv.slice(2);
const require = createRequire(join(projectRoot, "package.json"));

let change = "none";
let withConfig = true;

/** A plugins/android/ entry or loaded file: "./plugins/android/x", ["./plugins/android/x", {…}], or its path in loadedModules. */
const inAndroidFolder = (name) => typeof name === "string" && /^(\.[\\/])?plugins[\\/]android[\\/]/.test(name);

/** expo-secure-store's entry without A6's Android-only option: the bare name when nothing else is left. */
function withoutBackupOption([name, options]) {
  const { configureAndroidBackup: _android, ...rest } = options ?? {};
  return Object.keys(rest).length === 0 ? name : [name, rest];
}

function apply(loaded) {
  const result = JSON.parse(JSON.stringify(loaded));
  const exp = result.config.exp;
  if (change === "stripped") {
    // The project without the Android-only parts it has: the android block and the plugins/android/ entries and files.
    delete exp.android;
    exp.plugins = exp.plugins
      .filter((plugin) => !inAndroidFolder(Array.isArray(plugin) ? plugin[0] : plugin))
      .map((plugin) => (Array.isArray(plugin) && plugin[0] === "expo-secure-store" ? withoutBackupOption(plugin) : plugin));
    result.loadedModules = (result.loadedModules ?? []).filter((module) => !inAndroidFolder(module.path));
  }
  if (change === "androidBlock") {
    exp.android = {
      package: "io.github.pdotwalt.studiumautopilot",
      runtimeVersion: "a1",
      adaptiveIcon: { backgroundColor: "#faf6ee" },
      blockedPermissions: ["android.permission.READ_EXTERNAL_STORAGE", "android.permission.WRITE_EXTERNAL_STORAGE"],
    };
  }
  if (change === "pluginOption") {
    const widgets = exp.plugins.find((plugin) => Array.isArray(plugin) && plugin[0] === "expo-widgets");
    widgets[1].enableAndroid = true;
  }
  if (change === "secureStoreOption") {
    // A6's option, which only Android reads: given to a bare entry, or the one the project gives turned the other way.
    const at = exp.plugins.findIndex((plugin) => (Array.isArray(plugin) ? plugin[0] : plugin) === "expo-secure-store");
    if (at < 0) throw new Error('the Expo config has no "expo-secure-store" plugin entry to give options');
    const given = Array.isArray(exp.plugins[at]) ? exp.plugins[at][1]?.configureAndroidBackup : undefined;
    exp.plugins[at] = ["expo-secure-store", { configureAndroidBackup: given === false }];
  }
  const entry = [`./${pluginFile}`, { url: "https://updates.example/runtime-a1/manifest.json" }];
  const file = { type: "file", path: pluginFile };
  if (change === "pluginEntry" || change === "localPlugin") exp.plugins.push(entry);
  if (change === "pluginFile" || change === "localPlugin") result.loadedModules = [...(result.loadedModules ?? []), file];
  return result;
}

// Config.js first: ExpoConfig.js loads Options.js, which keeps whichever Config.js it got.
const configPath = require.resolve("@expo/fingerprint/build/Config.js");
const realConfig = require(configPath);
require.cache[configPath].exports = {
  loadConfigAsync: (...args) => (withConfig ? realConfig.loadConfigAsync(...args) : Promise.resolve(null)),
  normalizeSourceSkips: realConfig.normalizeSourceSkips,
};
const expoConfigPath = require.resolve("@expo/fingerprint/build/ExpoConfig.js");
const realExpoConfig = require(expoConfigPath);
let loaded;
require.cache[expoConfigPath].exports = {
  getExpoConfigAsync: async (root, options) => {
    loaded ??= await realExpoConfig.getExpoConfigAsync(root, options);
    return apply(loaded);
  },
};
const { createFingerprintAsync } = require("@expo/fingerprint");

async function each(fingerprint, changes = CHANGES) {
  const hashes = {};
  for (change of changes) hashes[change] = await fingerprint();
  change = "none";
  return hashes;
}

let result;
if (mode === "ios" || mode === "android") {
  result = await each(() => platformFingerprint(projectRoot, mode));
  if (mode === "android") {
    const copied = join(projectRoot, "plugins", "android", "notifications", `FingerprintTest${process.pid}.kt`);
    writeFileSync(copied, "package io.github.pdotwalt.studiumautopilot.notifications\n");
    try {
      const [android, ios] = [await platformFingerprint(projectRoot, "android"), await platformFingerprint(projectRoot, "ios")];
      result.copied = { android, ios };
    } finally {
      rmSync(copied, { force: true });
    }
  }
} else if (mode === "unset") {
  delete process.env.SA_FINGERPRINT_PLATFORM;
  const both = ["none", "androidBlock"];
  result = { withConfig: await each(() => combinedFingerprint(projectRoot), both) };
  withConfig = false;
  result.withoutConfig = await each(() => combinedFingerprint(projectRoot), both);
  result.iosWithoutConfig = await each(
    async () => (await createFingerprintAsync(projectRoot, { platforms: ["ios"], silent: true })).hash,
    [...CHANGES, "stripped"],
  );
  withConfig = true;
  process.env.SA_FINGERPRINT_PLATFORM = "web";
  result.badValue = await createFingerprintAsync(projectRoot, { silent: true }).then(
    () => null,
    (error) => String(error?.message ?? error),
  );
  delete process.env.SA_FINGERPRINT_PLATFORM;
} else {
  throw new Error(`mode must be ios, android or unset, not "${mode}"`);
}
console.log(JSON.stringify(result));
