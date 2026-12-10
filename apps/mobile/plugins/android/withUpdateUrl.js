/**
 * Points the Android binary's over-the-air updates at its own runtime line (docs/device-setup.md › Android): the same site as
 * `updates.url`, with `runtime-<android.runtimeVersion>/` in place of the top level's runtime, so an Android binary never asks
 * for an update built for iOS. expo-updates' own plugin writes the manifest's `EXPO_UPDATE_URL` from `updates.url`; Expo registers
 * it after the app's plugins and runs a later-registered manifest step first, so this one has the last word. `scripts/release.sh
 * update --platform android` publishes where `androidUpdateUrl` says, the same function this plugin writes.
 *
 * It also makes the Gradle build refuse a manifest whose updates don't fit the JavaScript it bundles (`UPDATES_CHECK`).
 */
// Expo loads config plugins with require(), so this file is CommonJS and runs in Node.
/* global require, module */
// eslint-disable-next-line @typescript-eslint/no-require-imports -- a CommonJS config plugin, see above
const { AndroidConfig, withAndroidManifest, withAppBuildGradle } = require("expo/config-plugins");

const UPDATE_URL = "expo.modules.updates.EXPO_UPDATE_URL";

/**
 * EXPO_PUBLIC_SA_DEBUG=1 turns updates off at prebuild (`updates.enabled` in app.config.ts), in the manifest, which expo-updates
 * reads and Gradle never changes; at Gradle time it decides the bundled JavaScript. A screenshot build bundled onto a release
 * prebuild would ask the update site and run the newest update from its second start, without the launch-URL reader; a
 * release-like build onto a screenshot prebuild would never update. So `app/build.gradle` refuses when the two disagree.
 */
const UPDATES_CHECK = String.raw`// @generated begin studium-autopilot updates-check (apps/mobile/plugins/android/withUpdateUrl.js)
def saUpdates = (file("src/main/AndroidManifest.xml").text =~ /android:name="expo\.modules\.updates\.ENABLED"\s+android:value="(true|false)"/)
def saDebug = System.getenv("EXPO_PUBLIC_SA_DEBUG") == "1"
if (!saUpdates.find()) {
  throw new GradleException("src/main/AndroidManifest.xml says nothing on expo.modules.updates.ENABLED: run expo prebuild again")
}
if ((saUpdates.group(1) == "true") == saDebug) {
  throw new GradleException(saDebug
    ? "EXPO_PUBLIC_SA_DEBUG=1, but android/ was prebuilt without it, with over-the-air updates on: the screenshot build would run the newest update. Prebuild with EXPO_PUBLIC_SA_DEBUG=1 --clean (docs/device-setup.md, Build and run)"
    : "No EXPO_PUBLIC_SA_DEBUG=1, but android/ was prebuilt with it, with over-the-air updates off. Prebuild without it, --clean (docs/device-setup.md, Build and run)")
}
// @generated end studium-autopilot updates-check`;

/**
 * The address Android's binaries ask for updates: `updates.url` with Android's runtime. The site keeps iOS's runtimes as
 * `runtime-<number>/`, so Android's are `a<number>` and can never name one of them. Throws when either doesn't fit.
 */
function androidUpdateUrl(config) {
  const runtime = config.android?.runtimeVersion;
  if (typeof runtime !== "string" || !/^a[0-9]+$/.test(runtime)) {
    throw new Error(`android.runtimeVersion must be a<n> (a1, a2, …), Android's own runtime line, not ${JSON.stringify(runtime)}`);
  }
  const site = /^(https:\/\/.+)\/runtime-[^/]+\/manifest\.json$/.exec(config.updates?.url ?? "")?.[1];
  if (!site) throw new Error(`updates.url must be https://…/runtime-<n>/manifest.json, not ${JSON.stringify(config.updates?.url)}`);
  return `${site}/runtime-${runtime}/manifest.json`;
}

function withUpdateUrl(config) {
  const url = androidUpdateUrl(config);
  const withUrl = withAndroidManifest(config, (config) => {
    const application = AndroidConfig.Manifest.getMainApplicationOrThrow(config.modResults);
    AndroidConfig.Manifest.addMetaDataItemToMainApplication(application, UPDATE_URL, url);
    return config;
  });
  return withAppBuildGradle(withUrl, (config) => {
    if (config.modResults.language !== "groovy") throw new Error("app/build.gradle isn't Groovy: the updates check needs it");
    // A prebuild without --clean finds the check of the one before: replaced, never twice.
    const earlier = /\n*\/\/ @generated begin studium-autopilot updates-check[\s\S]*?\/\/ @generated end studium-autopilot updates-check\n?/;
    config.modResults.contents = `${config.modResults.contents.replace(earlier, "").trimEnd()}\n\n${UPDATES_CHECK}\n`;
    return config;
  });
}

module.exports = withUpdateUrl;
module.exports.androidUpdateUrl = androidUpdateUrl;
