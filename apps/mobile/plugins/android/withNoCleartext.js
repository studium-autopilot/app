/**
 * `usesCleartextTraffic="false"` in the manifest: no `http://` from the app, whatever a library asks (rule 10's HTTPS-only
 * promises). Android's default since API 28 is the same; the attribute keeps it if a manifest merge or a target change would
 * loosen it. The debug manifest's own `tools:replace` still lets Metro's `http://` through in development builds. Backup and
 * transfer are `withBackupRules.js`'s.
 */
// Expo loads config plugins with require(), so this file is CommonJS and runs in Node.
/* global require, module */
// eslint-disable-next-line @typescript-eslint/no-require-imports -- a CommonJS config plugin, see above
const { AndroidConfig, withAndroidManifest } = require("expo/config-plugins");

function withNoCleartext(config) {
  return withAndroidManifest(config, (config) => {
    AndroidConfig.Manifest.getMainApplicationOrThrow(config.modResults).$["android:usesCleartextTraffic"] = "false";
    return config;
  });
}

module.exports = withNoCleartext;
