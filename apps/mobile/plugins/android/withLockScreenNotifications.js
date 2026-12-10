/**
 * A secure lock screen shows none of the app's notifications, under every lock-screen setting of the student's (rule 10,
 * docs/screens.md › Notifications), and a tap opens the page the notification is about: copies `notifications/*.kt` into the
 * app's sources and declares their receiver in place of expo-notifications' own, with the same actions (scheduling, the alarm,
 * the reboot, an app update). expo-notifications sends each of them to the app's receiver that answers the action, so with its
 * own removed every notification is built through `LockScreenPresentation`.
 */
// Expo loads config plugins with require(), so this file is CommonJS and runs in Node.
/* global require, module, __dirname */
// eslint-disable-next-line @typescript-eslint/no-require-imports -- a CommonJS config plugin, see above
const { AndroidConfig, withAndroidManifest, withDangerousMod } = require("expo/config-plugins");
// eslint-disable-next-line @typescript-eslint/no-require-imports -- see above
const fs = require("node:fs");
// eslint-disable-next-line @typescript-eslint/no-require-imports -- see above
const path = require("node:path");

const EXPO_RECEIVER = "expo.modules.notifications.service.NotificationsService";
const SOURCES = path.join(__dirname, "notifications");
/** The package of the Kotlin files, below the app's own. */
const SUBPACKAGE = "notifications";

/** expo-notifications' receiver's actions (its AndroidManifest.xml), which the app's receiver answers in its place. */
const ACTIONS = [
  "expo.modules.notifications.NOTIFICATION_EVENT",
  "android.intent.action.BOOT_COMPLETED",
  "android.intent.action.REBOOT",
  "android.intent.action.QUICKBOOT_POWERON",
  "com.htc.intent.action.QUICKBOOT_POWERON",
  "android.intent.action.MY_PACKAGE_REPLACED",
];

function receivers(appPackage) {
  return [
    // Removed from the merged manifest: two receivers of one action would leave it to the order which one builds a notification.
    { $: { "android:name": EXPO_RECEIVER, "tools:node": "remove" } },
    {
      $: { "android:name": `${appPackage}.${SUBPACKAGE}.LockScreenNotificationsService`, "android:enabled": "true", "android:exported": "false" },
      "intent-filter": [{ action: ACTIONS.map((name) => ({ $: { "android:name": name } })) }],
    },
  ];
}

function withLockScreenNotifications(config) {
  const appPackage = config.android?.package;
  if (!appPackage) throw new Error("android.package is missing: the notification receiver lives in the app's package");
  // NotificationTap.kt's APP_SCHEME: a tap opens the app's own link.
  if (config.scheme !== "studiumautopilot") throw new Error(`scheme is ${JSON.stringify(config.scheme)}: change APP_SCHEME in notifications/NotificationTap.kt with it`);
  const withManifest = withAndroidManifest(config, (config) => {
    const manifest = config.modResults.manifest;
    manifest.$["xmlns:tools"] ??= "http://schemas.android.com/tools";
    const application = AndroidConfig.Manifest.getMainApplicationOrThrow(config.modResults);
    const ours = new Set([EXPO_RECEIVER, `${appPackage}.${SUBPACKAGE}.LockScreenNotificationsService`]);
    // A prebuild without --clean finds the two of the one before: replaced, never twice.
    application.receiver = [...(application.receiver ?? []).filter((r) => !ours.has(r.$["android:name"])), ...receivers(appPackage)];
    return config;
  });
  return withDangerousMod(withManifest, [
    "android",
    (config) => {
      const target = path.join(config.modRequest.platformProjectRoot, "app/src/main/java", ...appPackage.split("."), SUBPACKAGE);
      fs.mkdirSync(target, { recursive: true });
      for (const name of fs.readdirSync(SOURCES).filter((file) => file.endsWith(".kt"))) {
        const source = fs.readFileSync(path.join(SOURCES, name), "utf8");
        const expected = `package io.github.pdotwalt.studiumautopilot.${SUBPACKAGE}`;
        if (!source.startsWith(expected)) throw new Error(`${name} must start with "${expected}"`);
        fs.writeFileSync(path.join(target, name), source.replace(expected, `package ${appPackage}.${SUBPACKAGE}`));
      }
      return config;
    },
  ]);
}

module.exports = withLockScreenNotifications;
