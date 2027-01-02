/**
 * What the student changes on the phone while the app is open. Text size: the activity takes it on as it runs, as it does dark mode
 * and the window's size; without `fontScale` in the manifest Android builds the activity anew, and the page the student was on is
 * gone. Dark mode: React Native sets Android's bar with the three buttons light or dark only when the activity starts, so the
 * activity sets it again with every change, the app's own Darstellung included.
 */
// Expo loads config plugins with require(), so this file is CommonJS and runs in Node.
/* global require, module */
// eslint-disable-next-line @typescript-eslint/no-require-imports -- a CommonJS config plugin, see above
const { AndroidConfig, CodeGenerator, withAndroidManifest, withMainActivity } = require("expo/config-plugins");

// The activity's own configuration, read after `super` has put Darstellung into it: `newConfig` is the phone's.
const FOLLOW = `  override fun onConfigurationChanged(newConfig: android.content.res.Configuration) {
    super.onConfigurationChanged(newConfig)
    val night = resources.configuration.uiMode and android.content.res.Configuration.UI_MODE_NIGHT_MASK
    androidx.core.view.WindowInsetsControllerCompat(window, window.decorView).isAppearanceLightNavigationBars =
      night != android.content.res.Configuration.UI_MODE_NIGHT_YES
  }`;

function withPhoneSettings(config) {
  const withTextSize = withAndroidManifest(config, (config) => {
    const activity = AndroidConfig.Manifest.getMainActivityOrThrow(config.modResults);
    const handled = (activity.$["android:configChanges"] ?? "").split("|").filter(Boolean);
    activity.$["android:configChanges"] = [...new Set([...handled, "fontScale"])].join("|");
    return config;
  });
  return withMainActivity(withTextSize, (config) => {
    config.modResults.contents = CodeGenerator.mergeContents({
      ...{ src: config.modResults.contents, tag: "studium-autopilot phone-settings", newSrc: FOLLOW },
      ...{ anchor: /^class MainActivity\b.*\{$/m, offset: 1, comment: "//" },
    }).contents;
    return config;
  });
}

module.exports = withPhoneSettings;
