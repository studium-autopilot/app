import { mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import type { ExpoConfig } from "expo/config";
import { describe, expect, it } from "vitest";
import config from "./app.config";

const require = createRequire(import.meta.url);
// A CommonJS config plugin, as Expo loads it.
const withUpdateUrl = require("./plugins/android/withUpdateUrl.js") as {
  (
    config: ExpoConfig,
  ): ExpoConfig & { mods: { android: { manifest: Mod<Manifest>; appBuildGradle: Mod<GradleFile> } } };
  androidUpdateUrl: (config: ExpoConfig) => string;
};
type Mod<T> = (config: unknown) => Promise<{ modResults: T }>;
type Manifest = {
  manifest: { application: { $: Record<string, string>; "meta-data": { $: Record<string, string> }[] }[] };
};
type GradleFile = { language: string; contents: string };
const withNoCleartext = require("./plugins/android/withNoCleartext.js") as (
  config: ExpoConfig,
) => ExpoConfig & { mods: { android: { manifest: Mod<Manifest> } } };

// The App Store label for 1.0 (App Privacy): these five types, each for the app's function only, linked, not tracking. The
// binary's PrivacyInfo.xcprivacy must say the same, and it can only change with a new binary.
const LABEL = [
  "NSPrivacyCollectedDataTypeUserID",
  "NSPrivacyCollectedDataTypeOtherUserContent",
  "NSPrivacyCollectedDataTypeCoarseLocation",
  "NSPrivacyCollectedDataTypeOtherUsageData",
  "NSPrivacyCollectedDataTypeOtherDataTypes",
];

describe("app.config.ts privacy manifest", () => {
  it("declares the App Store label's five collected types, for app functionality only, linked, never tracking", () => {
    const manifest = config.ios?.privacyManifests;
    expect(manifest?.NSPrivacyTracking).toBe(false);
    expect(manifest?.NSPrivacyCollectedDataTypes).toEqual(
      LABEL.map((type) => ({
        NSPrivacyCollectedDataType: type,
        NSPrivacyCollectedDataTypeLinked: true,
        NSPrivacyCollectedDataTypeTracking: false,
        NSPrivacyCollectedDataTypePurposes: ["NSPrivacyCollectedDataTypePurposeAppFunctionality"],
      })),
    );
  });
});

// docs/connector.md: the connector's page links to /approve/<token>, which must open the app, and only that.
describe("the connector's approval link", () => {
  it("opens the app on iOS through the connector's host (Associated Domains), and on Android as a verified App Link of /approve/ alone", () => {
    expect(config.ios?.associatedDomains).toEqual(["applinks:mcp.studium-autopilot.de"]);
    expect(config.android?.intentFilters).toEqual([
      {
        action: "VIEW",
        autoVerify: true,
        data: [{ scheme: "https", host: "mcp.studium-autopilot.de", pathPrefix: "/approve/" }],
        category: ["BROWSABLE", "DEFAULT"],
      },
    ]);
    expect(config.scheme).toBe("studiumautopilot");
  });
});

describe("Android's update address", () => {
  it("is the iOS address's site with runtime-a7, Android's own runtime line", () => {
    expect(config.updates?.url).toBe("https://updates.studium-autopilot.de/runtime-12/manifest.json");
    expect(withUpdateUrl.androidUpdateUrl(config)).toBe(
      "https://updates.studium-autopilot.de/runtime-a7/manifest.json",
    );
  });

  it("replaces the address expo-updates' plugin wrote into the Android manifest", async () => {
    const written = {
      $: { "android:name": "expo.modules.updates.EXPO_UPDATE_URL", "android:value": config.updates?.url ?? "" },
    };
    const manifest: Manifest = {
      manifest: { application: [{ $: { "android:name": ".MainApplication" }, "meta-data": [written] }] },
    };
    const modRequest = {
      platform: "android",
      modName: "manifest",
      projectRoot: ".",
      nextMod: async (next: unknown) => next,
    };
    const { modResults } = await withUpdateUrl(config).mods.android.manifest({
      ...config,
      modResults: manifest,
      modRequest,
    });
    expect(modResults.manifest.application[0]?.["meta-data"]).toEqual([
      {
        $: {
          "android:name": "expo.modules.updates.EXPO_UPDATE_URL",
          "android:value": "https://updates.studium-autopilot.de/runtime-a7/manifest.json",
        },
      },
    ]);
  });

  // The site keeps iOS's runtimes as runtime-<number>/: an Android runtime of that shape would ask for iOS's updates.
  it.each([["6"], ["4"], [undefined], ["A1"]])("refuses android.runtimeVersion %s", (runtime) => {
    const android = { ...config.android, runtimeVersion: runtime };
    expect(() => withUpdateUrl({ ...config, android })).toThrow("android.runtimeVersion must be a<n>");
  });

  // A screenshot build bundled onto a release prebuild asked the update site: the manifest's ENABLED is written at prebuild and
  // only there, while the debug flag decides the JavaScript at Gradle time (U-1).
  it("makes app/build.gradle refuse a build whose debug flag doesn't fit the manifest's updates, once per prebuild", async () => {
    const modRequest = {
      platform: "android",
      modName: "appBuildGradle",
      projectRoot: ".",
      nextMod: async (next: unknown) => next,
    };
    const gradle = async (contents: string) =>
      (
        await withUpdateUrl(config).mods.android.appBuildGradle({
          ...config,
          modResults: { language: "groovy", contents },
          modRequest,
        })
      ).modResults.contents;
    const once = await gradle("android {\n}\n");
    expect(once).toMatch(/^android \{\n\}\n\n\/\/ @generated begin studium-autopilot updates-check/);
    expect(once).toContain(
      'file("src/main/AndroidManifest.xml").text =~ /android:name="expo\\.modules\\.updates\\.ENABLED"',
    );
    expect(once).toContain('def saDebug = System.getenv("EXPO_PUBLIC_SA_DEBUG") == "1"');
    expect(once).toContain('if ((saUpdates.group(1) == "true") == saDebug) {');
    // A prebuild without --clean starts from the file the one before left.
    expect(await gradle(once)).toBe(once);
  });

  it("refuses an updates.url without a runtime folder", () => {
    const updates = { ...config.updates, url: "https://updates.studium-autopilot.de/manifest.json" };
    expect(() => withUpdateUrl.androidUpdateUrl({ ...config, updates })).toThrow(
      "updates.url must be https://…/runtime-<n>/manifest.json",
    );
  });
});

// The lock-screen plugin as app.config.ts lists it: removed from the list, no notification would be secret (rule 10).
const LOCK_SCREEN_PLUGIN = "./plugins/android/withLockScreenNotifications";
type Receiver = { $: Record<string, string>; "intent-filter"?: { action: { $: Record<string, string> }[] }[] };
type ReceiverManifest = {
  manifest: { $: Record<string, string>; application: { $: Record<string, string>; receiver?: Receiver[] }[] };
};
type LockScreenPlugin = (config: ExpoConfig) => {
  mods: { android: { manifest: Mod<ReceiverManifest>; dangerous: Mod<unknown> } };
};

function listedLockScreenPlugin(): LockScreenPlugin {
  const listed = config.plugins?.find((plugin) => plugin === LOCK_SCREEN_PLUGIN);
  if (!listed) throw new Error(`${LOCK_SCREEN_PLUGIN} is not in app.config.ts's plugins`);
  return require(`${listed}.js`) as LockScreenPlugin;
}

/** expo-notifications' receiver and the actions it answers, from the manifest of the version installed. */
function expoReceiver(): { name: string; actions: string[] } {
  const root = dirname(require.resolve("expo-notifications/package.json"));
  const manifest = readFileSync(join(root, "android/src/main/AndroidManifest.xml"), "utf8");
  const namespace = /namespace\s+["']([\w.]+)["']/.exec(readFileSync(join(root, "android/build.gradle"), "utf8"))?.[1];
  const receiver = /<receiver\s[^>]*android:name="(\.service\.NotificationsService)"[\s\S]*?<\/receiver>/.exec(
    manifest,
  );
  if (!namespace || !receiver?.[1])
    throw new Error("expo-notifications' manifest has no NotificationsService receiver");
  return {
    name: namespace + receiver[1],
    actions: [...receiver[0].matchAll(/<action android:name="([^"]+)"/g)].map((m) => m[1] ?? ""),
  };
}

const actionsOf = (receiver: Receiver) =>
  (receiver["intent-filter"] ?? []).flatMap((filter) => filter.action.map((a) => a.$["android:name"] ?? ""));

describe("Android's lock-screen notifications (rule 10)", () => {
  // Every notification is built by the app's receiver, which says what the lock screen shows of it (LockScreenPresentation.kt). With expo's receiver
  // beside it, the order of the manifest would decide which one builds a notification.
  it("replace expo-notifications' receiver with the app's, for every action expo's own answers", async () => {
    const expo = expoReceiver();
    expect(expo.actions.length).toBeGreaterThan(0);
    const other: Receiver = { $: { "android:name": "some.other.Receiver" } };
    const manifest: ReceiverManifest = {
      manifest: { $: {}, application: [{ $: { "android:name": ".MainApplication" }, receiver: [other] }] },
    };
    const modRequest = {
      platform: "android",
      modName: "manifest",
      projectRoot: ".",
      nextMod: async (next: unknown) => next,
    };
    const { modResults } = await listedLockScreenPlugin()(config).mods.android.manifest({
      ...config,
      modResults: manifest,
      modRequest,
    });
    expect(modResults.manifest.$["xmlns:tools"]).toBe("http://schemas.android.com/tools");
    const receivers = modResults.manifest.application[0]?.receiver ?? [];
    expect(receivers.filter((r) => r.$["android:name"] === expo.name)).toEqual([
      { $: { "android:name": expo.name, "tools:node": "remove" } },
    ]);
    const answering = receivers.filter((r) => actionsOf(r).some((action) => expo.actions.includes(action)));
    expect(answering.map((r) => r.$)).toEqual([
      {
        "android:name": `${config.android?.package}.notifications.LockScreenNotificationsService`,
        "android:enabled": "true",
        "android:exported": "false",
      },
    ]);
    expect(actionsOf(answering[0] as Receiver).sort()).toEqual([...expo.actions].sort());
    expect(receivers).toContain(other);
  });

  it("puts the receiver that presents through LockScreenPresentation into the app's package", async () => {
    const projectRoot = mkdtempSync(join(tmpdir(), "lock-screen-plugin-"));
    try {
      const modRequest = {
        platform: "android",
        modName: "dangerous",
        projectRoot,
        platformProjectRoot: projectRoot,
        nextMod: async (next: unknown) => next,
      };
      await listedLockScreenPlugin()(config).mods.android.dangerous({ ...config, modResults: {}, modRequest });
      const target = join(
        projectRoot,
        "app/src/main/java",
        ...(config.android?.package ?? "").split("."),
        "notifications",
      );
      expect(readdirSync(target).sort()).toEqual([
        "LockScreenNotificationsService.kt",
        "LockScreenPresentation.kt",
        "NotificationTap.kt",
      ]);
      const service = readFileSync(join(target, "LockScreenNotificationsService.kt"), "utf8");
      expect(service.split("\n")[0]).toBe(`package ${config.android?.package}.notifications`);
      expect(service).toMatch(/class LockScreenNotificationsService : NotificationsService\(\)/);
      expect(service).toMatch(
        /getPresentationDelegate\(context: Context\): PresentationDelegate = LockScreenPresentation\(context\)/,
      );
    } finally {
      rmSync(projectRoot, { recursive: true, force: true });
    }
  });
});

// Reminders on time ask the student (expoNotifier.android.ts); the permission that asks nobody is for alarm clocks and calendars.
it("Android may ask for exact alarms, and never takes them unasked", () => {
  expect(config.android?.permissions).toEqual(["android.permission.SCHEDULE_EXACT_ALARM"]);
});

describe("Android's German activity", () => {
  const GERMAN_PLUGIN = "./plugins/android/withGermanActivity";
  type GermanPlugin = (config: ExpoConfig) => {
    mods: { android: { mainActivity: Mod<GradleFile>; appBuildGradle: Mod<GradleFile> } };
  };

  it("starts with German, and the bundle keeps the German texts for every phone, once per prebuild", async () => {
    expect(config.plugins).toContain(GERMAN_PLUGIN);
    const bare = { name: config.name, slug: config.slug };
    const run = async (modName: "mainActivity" | "appBuildGradle", contents: string) => {
      const modRequest = { platform: "android", modName, projectRoot: ".", nextMod: async (next: unknown) => next };
      const mod = (require(`${GERMAN_PLUGIN}.js`) as GermanPlugin)(bare).mods.android[modName];
      const modResults = { language: modName === "mainActivity" ? "kt" : "groovy", contents };
      return (await mod({ ...bare, modResults, modRequest })).modResults.contents;
    };
    const activity = await run("mainActivity", "class MainActivity : ReactActivity() {\n}\n");
    expect(activity).toMatch(
      /ReactActivity\(\) \{\n[\s\S]*override fun attachBaseContext[\s\S]*Locale\.GERMANY[\s\S]*\n\}\n$/,
    );
    expect(await run("mainActivity", activity)).toBe(activity);
    const gradle = await run("appBuildGradle", "android {\n}\n");
    expect(gradle).toMatch(/^android \{\n[\s\S]*bundle \{ language \{ enableSplit = false \} \}[\s\S]*\n\}\n$/);
    expect(await run("appBuildGradle", gradle)).toBe(gradle);
  });
});

describe("Android's network rules", () => {
  it("turns cleartext off for the release (rule 10)", async () => {
    expect(config.plugins).toContain("./plugins/android/withNoCleartext");
    const manifest: Manifest = {
      manifest: { application: [{ $: { "android:name": ".MainApplication" }, "meta-data": [] }] },
    };
    const modRequest = {
      platform: "android",
      modName: "manifest",
      projectRoot: ".",
      nextMod: async (next: unknown) => next,
    };
    // On a bare config: the listed plugins' own manifest steps (lock screen, backup) have tests of their own.
    const bare = { name: config.name, slug: config.slug };
    const { modResults } = await withNoCleartext(bare).mods.android.manifest({
      ...bare,
      modResults: manifest,
      modRequest,
    });
    expect(modResults.manifest.application[0]?.$["android:usesCleartextTraffic"]).toBe("false");
  });
});

describe("iOS's Info.plist", () => {
  it("has no Face ID text: the app never asks for biometrics", async () => {
    const mods = (config as ExpoConfig & { mods: { ios: { infoPlist: Mod<Record<string, unknown>> } } }).mods;
    const modRequest = {
      platform: "ios",
      modName: "infoPlist",
      projectRoot: ".",
      nextMod: async (next: unknown) => next,
    };
    const { modResults } = await mods.ios.infoPlist({
      ...config,
      modResults: { NSFaceIDUsageDescription: "Allow $(PRODUCT_NAME) …", CFBundleDevelopmentRegion: "de" },
      modRequest,
    });
    expect(modResults).toEqual({ CFBundleDevelopmentRegion: "de" });
  });
});
