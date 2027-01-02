/**
 * German as the language of the app's activity, whatever the phone's: the date picker's months and weekdays, and the words Android
 * itself puts into the app's fields and dialogs. The activity starts with it (`attachBaseContext`), so it is never built a second
 * time, as it would be when the app set Android's language per app (which exists from Android 13 only). Google Play otherwise
 * leaves the libraries' German texts out of what a phone in another language gets, so the bundle isn't split by language.
 */
// Expo loads config plugins with require(), so this file is CommonJS and runs in Node.
/* global require, module */
// eslint-disable-next-line @typescript-eslint/no-require-imports -- a CommonJS config plugin, see above
const { CodeGenerator, withAppBuildGradle, withMainActivity } = require("expo/config-plugins");

// Only the language is set: the font size (0: unset), dark mode and the window's size stay the phone's.
const ATTACH = `  override fun attachBaseContext(newBase: android.content.Context) {
    val german = android.content.res.Configuration()
    german.fontScale = 0f
    german.setLocale(java.util.Locale.GERMANY)
    super.attachBaseContext(newBase.createConfigurationContext(german))
  }`;

const add = (src, tag, anchor, newSrc) =>
  CodeGenerator.mergeContents({ src, tag: `studium-autopilot ${tag}`, anchor, offset: 1, comment: "//", newSrc }).contents;

function withGermanActivity(config) {
  const withActivity = withMainActivity(config, (config) => {
    config.modResults.contents = add(config.modResults.contents, "german-activity", /^class MainActivity\b.*\{$/m, ATTACH);
    return config;
  });
  return withAppBuildGradle(withActivity, (config) => {
    config.modResults.contents = add(config.modResults.contents, "german-bundle", /^android \{$/m, "    bundle { language { enableSplit = false } }");
    return config;
  });
}

module.exports = withGermanActivity;
