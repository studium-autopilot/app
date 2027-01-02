import { copyFileSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { ExpoConfig } from "expo/config";
import { withInfoPlist, withPodfile, withXcodeProject, type ConfigPlugin } from "expo/config-plugins";

/**
 * EXPO_PUBLIC_SA_DEBUG=1 marks a simulator screenshot build (scripts/mac-build-sim.sh): it keeps the launch arguments, the widget
 * preview screen and its native module (`modules/widget-preview`). Every other build, and every over-the-air update, leaves it
 * unset, so none of that is in the app.
 */
const debug = process.env.EXPO_PUBLIC_SA_DEBUG === "1";

/** Autolinking can only exclude a module per build through the Podfile: `use_expo_modules!` gets an exclude list. */
const withoutScreenshotModule: ConfigPlugin = (config) =>
  withPodfile(config, (podfile) => {
    const call = /^(\s*)use_expo_modules!\s*$/m;
    if (!call.test(podfile.modResults.contents)) {
      throw new Error("Podfile: no plain `use_expo_modules!` line for the exclude list");
    }
    podfile.modResults.contents = podfile.modResults.contents.replace(
      call,
      '$1use_expo_modules!(exclude: ["widget-preview"])',
    );
    return podfile;
  });

/**
 * The app's folder in iCloud Drive, for students who keep their documents there (`services/documentStorage.ts`). It shows as
 * "iCloud Drive › Studium Autopilot" in the Files app and on a Mac.
 */
const ICLOUD_CONTAINER = "iCloud.io.github.pdotwalt.studiumautopilot";

const iCloudEntitlements = {
  "com.apple.developer.icloud-container-identifiers": [ICLOUD_CONTAINER],
  "com.apple.developer.ubiquity-container-identifiers": [ICLOUD_CONTAINER],
  "com.apple.developer.icloud-services": ["CloudDocuments"],
};

/**
 * App Attest for the AI connector's new links (`modules/app-attest`, docs/connector.md › App Attest). Production in every build,
 * a development one too: the server then trusts one environment only, Apple's production AAGUID.
 */
const appAttestEntitlement = { "com.apple.developer.devicecheck.appattest-environment": "production" };

const iCloudFolder = {
  NSUbiquitousContainers: {
    [ICLOUD_CONTAINER]: {
      NSUbiquitousContainerIsDocumentScopePublic: true,
      NSUbiquitousContainerName: "Studium Autopilot",
      NSUbiquitousContainerSupportedFolderLevels: "Any",
    },
  },
};

/**
 * Home-screen and lock-screen widgets (expo-widgets). Names match `createWidget(...)` in `widgets/*.tsx`; the accessory families
 * are the lock screen, where only module codes and kinds may show.
 */
const widgetsPlugin: [string, Record<string, unknown>] = [
  "expo-widgets",
  {
    bundleIdentifier: "io.github.pdotwalt.studiumautopilot.widgets",
    groupIdentifier: "group.io.github.pdotwalt.studiumautopilot",
    widgets: [
      {
        name: "NextDateWidget",
        displayName: "Nächste Frist",
        description: "Die nächste Frist oder Prüfung.",
        supportedFamilies: ["systemSmall", "accessoryRectangular", "accessoryCircular", "accessoryInline"],
      },
      {
        name: "TodayWidget",
        displayName: "Heute",
        description: "Deine Lehrveranstaltungen heute und die nächste Frist.",
        supportedFamilies: ["systemMedium"],
      },
      {
        name: "WeekWidget",
        displayName: "Woche",
        description: "Dein Stundenplan für diese Woche.",
        supportedFamilies: ["systemLarge"],
      },
      {
        name: "NextClassWidget",
        displayName: "Nächste Veranstaltung",
        description: "Die nächste Lehrveranstaltung mit Raum.",
        supportedFamilies: ["accessoryRectangular", "accessoryCircular", "accessoryInline"],
      },
      {
        name: "LearnWidget",
        displayName: "Lernen",
        description: "Deine Lernzeit heute und die fälligen Karten.",
        supportedFamilies: ["systemSmall", "accessoryRectangular", "accessoryCircular", "accessoryInline"],
      },
    ],
  },
];

/** expo-widgets' name for the widget extension's target and folder. */
const WIDGET_TARGET = "ExpoWidgetsTarget";

/**
 * The widget extension's own privacy manifest: App Store Connect checks every binary in the app (ITMS-91053), and the extension
 * reads its timelines from the App Group's user defaults. Nothing is collected or tracked. It runs after expo-widgets created the
 * target: Expo runs Xcode-project steps in the reverse order of registration, and this is registered before the plugins list.
 */
const WIDGET_PRIVACY = `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>NSPrivacyAccessedAPITypes</key>
  <array>
    <dict>
      <key>NSPrivacyAccessedAPIType</key>
      <string>NSPrivacyAccessedAPICategoryUserDefaults</string>
      <key>NSPrivacyAccessedAPITypeReasons</key>
      <array><string>CA92.1</string><string>1C8F.1</string></array>
    </dict>
  </array>
  <key>NSPrivacyCollectedDataTypes</key>
  <array/>
  <key>NSPrivacyTracking</key>
  <false/>
</dict>
</plist>
`;

/**
 * The display serif (`DISPLAY_FONT`) for the widgets' large line. iOS draws widgets in the extension's own process, which knows no
 * font the app loads: without its own copy, named in its Info.plist, the line came out in a system font.
 */
const WIDGET_FONT = "VollkornLF-Medium.ttf";

/** The extension's Info.plist, as expo-widgets wrote it or kept it from the last prebuild, with the font named in it once. */
function nameWidgetFont(path: string): void {
  const plist = readFileSync(path, "utf8");
  if (plist.includes("UIAppFonts")) return;
  const end = plist.lastIndexOf("</dict>");
  if (end < 0) throw new Error(`${path}: no <dict> to name the widgets' font in`);
  const fonts = `  <key>UIAppFonts</key>\n  <array><string>${WIDGET_FONT}</string></array>\n`;
  writeFileSync(path, plist.slice(0, end) + fonts + plist.slice(end));
}

/** The files the widget extension needs besides expo-widgets' own: its privacy manifest and the display serif. */
const withWidgetFiles: ConfigPlugin = (config) =>
  withXcodeProject(config, (config) => {
    const project = config.modResults;
    const target = project.findTargetKey(WIDGET_TARGET);
    const group = project.findPBXGroupKey({ name: WIDGET_TARGET });
    if (!target || !group) throw new Error(`Xcode project: no ${WIDGET_TARGET} target to give its files`);
    const folder = join(config.modRequest.platformProjectRoot, WIDGET_TARGET);
    writeFileSync(join(folder, "PrivacyInfo.xcprivacy"), WIDGET_PRIVACY);
    copyFileSync(join(config.modRequest.projectRoot, "assets/fonts", WIDGET_FONT), join(folder, WIDGET_FONT));
    nameWidgetFont(join(folder, "Info.plist"));
    // The extension's own Resources phase: the library's lookup falls back to the app's, which would then copy two manifests.
    const resources: Record<string, { files: { comment?: string }[] } | string> =
      project.hash.project.objects.PBXResourcesBuildPhase ?? {};
    const own = (): { files: { comment?: string }[] } | undefined => {
      const targetSection = project.pbxNativeTargetSection()[target];
      return targetSection.buildPhases
        .map((phase: { value: string }) => resources[phase.value])
        .find((phase: unknown) => typeof phase === "object");
    };
    if (!own()) project.addBuildPhase([], "PBXResourcesBuildPhase", "Resources", target);
    for (const file of ["PrivacyInfo.xcprivacy", WIDGET_FONT])
      if (!own()?.files.some(({ comment }) => comment?.startsWith(file)))
        project.addResourceFile(file, { target }, group);
    return config;
  });

/** The AI connector's host (`services/connector/deps.ts`), whose `/approve/` links open the app. */
const CONNECTOR_HOST = "mcp.studium-autopilot.de";

/**
 * No Face ID text: the app keeps its secrets without biometrics (`native/expoSecrets.ts`), and a usage text for a permission it
 * never asks for is one more thing App Review asks about. expo-secure-store's plugin writes its English default; this runs after
 * it (registered before the plugins list, as above), keeping the `expo-secure-store` plugin entry bare.
 */
const withoutFaceIdText: ConfigPlugin = (config) =>
  withInfoPlist(config, (config) => {
    delete config.modResults.NSFaceIDUsageDescription;
    return config;
  });

/** The Expo project (expo.dev, account pp11): the builds (EAS Build). */
const EXPO_PROJECT_ID = "b8789a60-eb84-427f-b9fb-a3ed6d176217";

// Over-the-air updates reach only binaries with the same runtime. Raise it in the commit that changes native code: plugins or
// infoPlist here, a native dependency, or anything in modules/*/ios. Runtime 5 has runtime 4's native code: the flashcard decks'
// TestFlight builds take their own runtime so that updates for 1.0.0 (runtime 4) and for them never reach each other. Runtime 6
// adds sync between the student's devices to the document-files module (`SyncFolder.swift`, `SyncWatcher.swift`). Runtime 7
// adds the connector's universal link for approving a sign-in in the app (`associatedDomains`). Runtime 8 hardens the iOS
// document-files and mail-socket modules, updates the widgets and removes the unused Face ID usage description. Runtime 9
// was Philip's own test builds of 1.0.9, never released. Runtime 10 has runtime 8's native code: comments in the modules changed,
// and the fingerprint reads them too. Runtime 11 adds the background-time module: time to finish a refresh after leaving the app,
// and iOS app refresh; and the data-use module, which says whether the network costs data. Runtime 12 adds react-native-svg,
// which draws Heute's picture, and the display serif in the widget extension.
const RUNTIME_VERSION = "12";

const config: ExpoConfig = {
  name: "Studium Autopilot",
  slug: "studium-autopilot",
  owner: "pp11",
  version: "1.0.11",
  runtimeVersion: RUNTIME_VERSION,
  // Our own update address (scripts/release.sh update): Cloudflare Pages serves it (scripts/update-pages.sh), and since the name
  // is on our domain, moving the host later needs DNS only, not a new binary. Runtime 3 and older ask oracle. Android asks the
  // same site for its own runtime (plugins/android/withUpdateUrl.js). The app runs an update only if its manifest is signed by
  // the key that belongs to this certificate; the key never leaves the PC.
  updates: {
    url: `https://updates.studium-autopilot.de/runtime-${RUNTIME_VERSION}/manifest.json`,
    codeSigningCertificate: "./certs/certificate.pem",
    codeSigningMetadata: { keyid: "main", alg: "rsa-v1_5-sha256" },
    // A screenshot build must show the code it was built from, not the latest update.
    enabled: !debug,
  },
  scheme: "studiumautopilot",
  orientation: "default",
  userInterfaceStyle: "automatic",
  icon: "./assets/icon.png",
  ios: {
    bundleIdentifier: "io.github.pdotwalt.studiumautopilot",
    // iOS 18 icon appearances; the tinted one is greyscale, iOS colours it.
    icon: { light: "./assets/icon.png", dark: "./assets/icon-dark.png", tinted: "./assets/icon-tinted.png" },
    supportsTablet: true,
    entitlements: { ...iCloudEntitlements, ...appAttestEntitlement },
    // The connector's `/approve/<token>` opens the app's approval sheet (docs/connector.md): the host's
    // apple-app-site-association names this App ID for that path alone, so every other page of it stays in the browser.
    associatedDomains: [`applinks:${CONNECTOR_HOST}`],
    infoPlist: {
      CFBundleDevelopmentRegion: "de",
      // German as the app's only language, so iOS hyphenates and names its own buttons by German rules on a phone set to English.
      CFBundleLocalizations: ["de"],
      CFBundleAllowMixedLocalizations: true,
      // Downloaded documents live in Documents/ and show up in the Files app ("Auf meinem iPhone"), so GoodNotes can import them;
      // or in the app's folder in iCloud Drive, as the student chooses.
      UIFileSharingEnabled: true,
      LSSupportsOpeningDocumentsInPlace: true,
      ITSAppUsesNonExemptEncryption: false,
      // iOS app refresh (modules/background-time); expo-background-task's plugin adds its own mode and identifier to both.
      UIBackgroundModes: ["fetch"],
      BGTaskSchedulerPermittedIdentifiers: ["io.github.pdotwalt.studiumautopilot.refresh"],
      ...iCloudFolder,
    },
    // Merged at pod install with what the pods declare (React Native adds its own). Added here: UserDefaults in the App Group
    // the widgets read (expo-widgets) and the date of a file the student picks (expo-document-picker). The collected types are
    // the App Store label's five, each for the app's function only, linked to the student, never tracking. The AI connector
    // keeps a random link id, what the student shares and when the app last sent it; "Fehlt etwas?" receives its text; and
    // Cloudflare's analytics of our zone keep the update checks' and the connector's requests, with IP address and the country
    // derived from it, for at least 31 days. The widgets' own manifest stays empty: the extension sends nothing.
    privacyManifests: {
      NSPrivacyAccessedAPITypes: [
        {
          NSPrivacyAccessedAPIType: "NSPrivacyAccessedAPICategoryUserDefaults",
          NSPrivacyAccessedAPITypeReasons: ["CA92.1", "1C8F.1"],
        },
        {
          NSPrivacyAccessedAPIType: "NSPrivacyAccessedAPICategoryFileTimestamp",
          NSPrivacyAccessedAPITypeReasons: ["C617.1", "3B52.1"],
        },
      ],
      NSPrivacyCollectedDataTypes: [
        "NSPrivacyCollectedDataTypeUserID",
        "NSPrivacyCollectedDataTypeOtherUserContent",
        "NSPrivacyCollectedDataTypeCoarseLocation",
        "NSPrivacyCollectedDataTypeOtherUsageData",
        "NSPrivacyCollectedDataTypeOtherDataTypes",
      ].map((type) => ({
        NSPrivacyCollectedDataType: type,
        NSPrivacyCollectedDataTypeLinked: true,
        NSPrivacyCollectedDataTypeTracking: false,
        NSPrivacyCollectedDataTypePurposes: ["NSPrivacyCollectedDataTypePurposeAppFunctionality"],
      })),
      NSPrivacyTracking: false,
    },
  },
  // Every key here and every plugin under plugins/android/ is Android's alone: fingerprint.config.js leaves them out of the iOS
  // fingerprint, so they never stop an iOS update. Edge-to-edge is SDK 58's default and has no switch.
  android: {
    // Permanent: Google Play and Android's update check know the app by it. The same name as the iOS bundle id.
    package: "io.github.pdotwalt.studiumautopilot",
    // Android's own runtime line: its native code differs from iOS's runtime 12, and no update may cross between them. Raise it
    // (a8, …) in the commit that changes Android's native code; its binary asks runtime-a7/ on the site above (withUpdateUrl).
    // a5 has a4's native code: only comments in the modules and plugins changed, which the fingerprint reads too. a6 updates
    // expo-background-task and expo-task-manager. a7 adds react-native-svg, as iOS's runtime 12 does.
    runtimeVersion: "a7",
    // The connector's `/approve/<token>` as a verified App Link (its assetlinks.json names this package and its signing
    // certificates): the approval sheet opens without a chooser. Only that path; the app's own scheme needs no filter here.
    intentFilters: [
      {
        action: "VIEW",
        autoVerify: true,
        data: [{ scheme: "https", host: CONNECTOR_HOST, pathPrefix: "/approve/" }],
        category: ["BROWSABLE", "DEFAULT"],
      },
    ],
    adaptiveIcon: { foregroundImage: "./assets/splash-icon.png", backgroundColor: "#faf6ee" },
    // What libraries declare and the app never uses; what stays is scripts/android-release.json, each with its reason, and the
    // release build refuses anything else. expo-file-system's storage (up to API 32): the app reads and writes only its own files
    // and the folder the student picks through the system's picker. The template's overlay: only the dev menu draws one.
    // WorkManager's foreground service: no background job runs as one. androidx.biometric (expo-secure-store): no secret asks
    // for a fingerprint. Firebase's push (expo-notifications): local notifications only, no push. The install referrer
    // (expo-application): never read. ShortcutBadger's launcher badges (expo-notifications): the app sets no badge count.
    blockedPermissions: [
      "android.permission.READ_EXTERNAL_STORAGE",
      "android.permission.WRITE_EXTERNAL_STORAGE",
      "android.permission.SYSTEM_ALERT_WINDOW",
      "android.permission.FOREGROUND_SERVICE",
      "android.permission.USE_BIOMETRIC",
      "android.permission.USE_FINGERPRINT",
      "com.google.android.c2dm.permission.RECEIVE",
      "com.google.android.finsky.permission.BIND_GET_INSTALL_REFERRER_SERVICE",
      "android.permission.READ_APP_BADGE",
      "com.sec.android.provider.badge.permission.READ",
      "com.sec.android.provider.badge.permission.WRITE",
      "com.htc.launcher.permission.READ_SETTINGS",
      "com.htc.launcher.permission.UPDATE_SHORTCUT",
      "com.sonyericsson.home.permission.BROADCAST_BADGE",
      "com.sonymobile.home.permission.PROVIDER_INSERT_BADGE",
      "com.anddoes.launcher.permission.UPDATE_COUNT",
      "com.majeur.launcher.permission.UPDATE_BADGE",
      "com.huawei.android.launcher.permission.CHANGE_BADGE",
      "com.huawei.android.launcher.permission.READ_SETTINGS",
      "com.huawei.android.launcher.permission.WRITE_SETTINGS",
      "com.oppo.launcher.permission.READ_SETTINGS",
      "com.oppo.launcher.permission.WRITE_SETTINGS",
      "me.everything.badger.permission.BADGE_COUNT_READ",
      "me.everything.badger.permission.BADGE_COUNT_WRITE",
    ],
  },
  plugins: [
    // Android's binary asks the same site for its own runtime line, runtime-<android.runtimeVersion>/, never iOS's.
    "./plugins/android/withUpdateUrl",
    // The app's own backup rules: Google's backup (end-to-end encrypted only) and a device transfer take the database alone. It
    // runs after every other plugin's manifest step (registered first), so no library's rules replace it.
    "./plugins/android/withBackupRules",
    // No http:// from the app, whatever a library's manifest asks (rule 10).
    "./plugins/android/withNoCleartext",
    "expo-router",
    "expo-status-bar",
    // The plugin writes the launch screen's colour only together with an image. The image is the icon's mark without its square,
    // on the page colour of the first screen (`theme.ts` bg); the light mark's top page is blue, the cream one would vanish.
    [
      "expo-splash-screen",
      {
        image: "./assets/splash-icon.png",
        imageWidth: 96,
        backgroundColor: "#faf6ee",
        dark: { image: "./assets/splash-icon-dark.png", backgroundColor: "#1b1813" },
      },
    ],
    "expo-sqlite",
    // Its own Android backup rules would back up every shared preference: the app's (withBackupRules) take only the database.
    ["expo-secure-store", { configureAndroidBackup: false }],
    "expo-sharing",
    "expo-background-task",
    // Local notifications only: without a server there is no push, so no aps-environment entitlement (the plugin's default).
    ["expo-notifications", { enableRemoteNotifications: false }],
    // Android: no notification on a secure lock screen (secret, rule 10), and a tap opens its page.
    "./plugins/android/withLockScreenNotifications",
    widgetsPlugin,
  ],
  extra: { eas: { projectId: EXPO_PROJECT_ID } },
};

const withIosSteps = (config: ExpoConfig) => withoutFaceIdText(withWidgetFiles(config));

export default debug ? withIosSteps(config) : withoutScreenshotModule(withIosSteps(config));
