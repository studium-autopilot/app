/**
 * The native fingerprint per platform (`scripts/fingerprint.mjs`, `scripts/release.sh`). An over-the-air update reaches only the
 * binaries whose fingerprint it matches, and @expo/fingerprint hashes the whole Expo config and every local config-plugin file for
 * either platform, also under `--platform ios`. Without this file the first Android key would change the iOS fingerprint and stop
 * every iOS update of that runtime. So the iOS fingerprint leaves out what only Android's build reads, listed once in
 * `ANDROID_ONLY`. The Android fingerprint keeps everything: an iOS-only change costs Android at most a needless new runtime, never
 * an update its binary can't run.
 *
 * The Android fingerprint also hashes every file in `plugins/android/`, not only the plugins @expo/fingerprint loads: a plugin there
 * copies its folder's files into the native project (`withLockScreenNotifications.js`: `notifications/*.kt`), and a change to one
 * would otherwise ship in no new runtime.
 *
 * The iOS fingerprint also hashes the font `plugins/ios/withWidgetFiles.js` copies into the widget extension.
 *
 * The platform comes from SA_FINGERPRINT_PLATFORM, which `scripts/fingerprint.mjs` sets for `scripts/release.sh` and
 * `scripts/mac-build-sim.sh`. Unset, this file changes nothing, so every other fingerprint (eas-cli's for the build page, EAS's
 * build server, `npx @expo/fingerprint`) hashes as it did before it existed. A set value other than ios or android fails, from the
 * getter and the transform: @expo/fingerprint silently hashes without a config file that throws while loading, so nothing here
 * throws at load time, and `scripts/fingerprint.mjs` checks that the transform ran.
 */
// @expo/fingerprint loads this file with require(), so it is CommonJS; its own serializer makes a left-out key hash as if absent.
// eslint-disable-next-line @typescript-eslint/no-require-imports -- a CommonJS config file, see above
const { stringifyJsonSorted } = require("@expo/fingerprint/build/sourcer/Utils");

/**
 * What only Android's native build reads. Adding an Android-only key, plugin option or local config plugin: list it here, then
 * `scripts/release.sh fingerprint` must show the iOS fingerprint unchanged.
 */
const ANDROID_ONLY = {
  /** Top-level keys of the Expo config. */
  configKeys: ["android", "androidStatusBar", "androidNavigationBar"],
  /** Options of a config plugin that only its Android half reads, by plugin; "*" for every plugin (Expo's `android: {…}`). */
  pluginOptions: {
    "*": ["android"],
    "expo-widgets": ["enableAndroid"],
    "expo-secure-store": ["configureAndroidBackup"],
  },
  /** The folder of local config plugins that change only the Android project; a plugin listed from here is left out too. */
  pluginFolder: "plugins/android",
};

/** In the widget extension, which an update doesn't reach; the app's own copy travels with the JavaScript. */
const WIDGET_FONT = "assets/fonts/VollkornLF-Medium.ttf";

const MARK = Symbol.for("studium-autopilot.fingerprint");

/** The platform asked for, or undefined: unset, the fingerprint is the one of both platforms, as without this file. */
function platform() {
  const value = process.env.SA_FINGERPRINT_PLATFORM;
  if (value === undefined || value === "ios" || value === "android") return value;
  throw new Error(
    `SA_FINGERPRINT_PLATFORM is "${value}": set it to ios or android, or leave it unset for both platforms`,
  );
}

function fromPluginFolder(name) {
  return typeof name === "string" && name.replace(/^\.\//, "").startsWith(`${ANDROID_ONLY.pluginFolder}/`);
}

/** The iOS view of the Expo config: the same JSON with what only Android reads taken out; unchanged when there is none. */
function withoutAndroidOnly(contents) {
  const config = JSON.parse(contents);
  let changed = false;
  for (const key of ANDROID_ONLY.configKeys) {
    if (key in config) {
      delete config[key];
      changed = true;
    }
  }
  if (!Array.isArray(config.plugins)) return changed ? stringifyJsonSorted(config) : contents;
  config.plugins = config.plugins.flatMap((plugin) => {
    const [name, options] = Array.isArray(plugin) ? plugin : [plugin, undefined];
    if (fromPluginFolder(name)) {
      changed = true;
      return [];
    }
    if (options == null || typeof options !== "object" || Array.isArray(options)) return [plugin];
    const drop = [...ANDROID_ONLY.pluginOptions["*"], ...(ANDROID_ONLY.pluginOptions[name] ?? [])].filter(
      (key) => key in options,
    );
    if (drop.length === 0) return [plugin];
    changed = true;
    const kept = Object.entries(options).filter(([key]) => !drop.includes(key));
    // A plugin given options only for Android (A6's `configureAndroidBackup`) is the bare name iOS hashed before.
    return kept.length === 0 ? [name] : [[name, Object.fromEntries(kept)]];
  });
  return changed ? stringifyJsonSorted(config) : contents;
}

module.exports = {
  // Read by @expo/fingerprint on every run, so a getter follows the variable and throws outside the loader's catch.
  get ignorePaths() {
    return platform() === "ios" ? [`${ANDROID_ONLY.pluginFolder}/**/*`] : [];
  },
  get extraSources() {
    if (platform() === "android")
      return [{ type: "dir", filePath: ANDROID_ONLY.pluginFolder, reasons: ["androidPluginFiles"] }];
    return platform() === "ios" ? [{ type: "file", filePath: WIDGET_FONT, reasons: ["widgetFont"] }] : [];
  },
  fileHookTransform(source, chunk) {
    if (source.type !== "contents" || source.id !== "expoConfig") return chunk;
    const target = platform();
    if (target === undefined) return chunk;
    globalThis[MARK] = target;
    return target === "ios" ? withoutAndroidOnly(chunk) : chunk;
  },
};
