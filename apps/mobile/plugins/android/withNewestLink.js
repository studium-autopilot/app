/**
 * A tap on a widget or a notification opens its page also after Android ended the app's process. Android then makes the activity
 * anew with the link it was first opened with and hands it the tapped one (`onNewIntent`) while the app still loads. Expo's
 * activity wrapper drops it at that time, and React Native asks the activity for its link later (`getInitialURL`): the tap opened
 * Heute, or the page of an earlier tap. With `setIntent` the activity's link is the newest one.
 */
// Expo loads config plugins with require(), so this file is CommonJS and runs in Node.
/* global require, module */
// eslint-disable-next-line @typescript-eslint/no-require-imports -- a CommonJS config plugin, see above
const { withMainActivity } = require("expo/config-plugins");

const CLASS = /^class MainActivity\b.*\{$/m;
const METHOD = `
  // apps/mobile/plugins/android/withNewestLink.js
  override fun onNewIntent(intent: android.content.Intent) {
    setIntent(intent)
    super.onNewIntent(intent)
  }
`;

function withNewestLink(config) {
  return withMainActivity(config, (config) => {
    const { contents } = config.modResults;
    if (contents.includes(METHOD)) return config;
    if (!CLASS.test(contents) || contents.includes("onNewIntent")) {
      throw new Error("MainActivity: no plain class to add onNewIntent to, or it has one: look at withNewestLink.js");
    }
    config.modResults.contents = contents.replace(CLASS, (line) => line + METHOD);
    return config;
  });
}

module.exports = withNewestLink;
