import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { gunzipSync } from "node:zlib";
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

// iOS draws the widgets in the extension's own process: without its own copy of the serif their large line fell back to a system
// font, which no page of the app showed (02.01.).
describe("the widget extension's files", () => {
  const OURS = "./plugins/ios/withWidgetFiles";
  const FILES = ["PrivacyInfo.xcprivacy", "VollkornLF-Medium.ttf"];
  interface Project {
    parseSync(): Project;
    findTargetKey(name: string): string;
    pbxNativeTargetSection(): Record<string, { buildPhases: { value: string }[] }>;
    hash: { project: { objects: { PBXResourcesBuildPhase: Record<string, { files: { comment: string }[] }> } } };
  }
  type WidgetMods = { mods: { ios: { dangerous: Mod<void>; xcodeproj: Mod<Project> } } };

  /** A file of Expo's own template, which a prebuild starts from: one entry of its tar file. */
  function ofTemplate(file: string): Buffer {
    const tar = gunzipSync(readFileSync(join(dirname(require.resolve("expo/package.json")), "template.tgz")));
    for (let at = 0; at < tar.length;) {
      const name = tar.toString("utf8", at, at + 100).replace(/\0.*$/s, "");
      const size = parseInt(tar.toString("utf8", at + 124, at + 136), 8) || 0;
      if (name.endsWith(`/${file}`)) return tar.subarray(at + 512, at + 512 + size);
      at += 512 + Math.ceil(size / 512) * 512;
    }
    throw new Error(`no ${file} in Expo's template`);
  }

  /** A prebuild's two steps that make the extension, expo-widgets' own and ours, listed and run as `app.config.ts` and Expo do. */
  async function prebuild(platformProjectRoot: string): Promise<Project> {
    const projectRoot = dirname(require.resolve("./package.json"));
    const withWidgets = require("expo-widgets/app.plugin.js") as { default: (c: unknown, options: unknown) => unknown };
    const withWidgetFiles = require(OURS) as (c: unknown) => unknown;
    let made: unknown = { ...config, mods: undefined, _internal: { projectRoot } };
    for (const entry of config.plugins ?? []) {
      if (entry === OURS) made = withWidgetFiles(made);
      if (entry[0] === "expo-widgets") made = withWidgets.default(made, entry[1]);
    }
    const { mods } = made as WidgetMods;
    const path = join(platformProjectRoot, "project.pbxproj");
    writeFileSync(path, ofTemplate("project.pbxproj"));
    writeFileSync(join(platformProjectRoot, "Podfile"), ofTemplate("ios/Podfile"));
    const xcode = createRequire(require.resolve("expo/config-plugins"))("xcode") as { project(path: string): Project };
    const project = xcode.project(path).parseSync();
    const run = (modName: string) => ({
      ...config,
      modResults: project,
      modRequest: {
        platform: "ios",
        modName,
        projectName: "HelloWorld",
        projectRoot,
        platformProjectRoot,
        nextMod: async (next: unknown) => next,
      },
    });
    await mods.ios.dangerous(run("dangerous"));
    await mods.ios.xcodeproj(run("xcodeproj"));
    return project;
  }

  it("holds the display serif, names it in its Info.plist and copies each file once, also after a second prebuild", async () => {
    const root = mkdtempSync(join(tmpdir(), "sa-widgets-"));
    try {
      await prebuild(root);
      const project = await prebuild(root);
      const folder = join(root, "ExpoWidgetsTarget");
      expect(FILES.filter((file) => !existsSync(join(folder, file)))).toEqual([]);
      const info = readFileSync(join(folder, "Info.plist"), "utf8");
      expect(info.match(/<key>UIAppFonts<\/key>\s*<array>.*<\/array>/g)).toEqual([
        expect.stringContaining("<string>VollkornLF-Medium.ttf</string>"),
      ]);
      const phases = project.hash.project.objects.PBXResourcesBuildPhase;
      const target = project.pbxNativeTargetSection()[project.findTargetKey("ExpoWidgetsTarget")];
      expect(
        target?.buildPhases.flatMap(({ value }) => phases[value]?.files.map(({ comment }) => comment) ?? []),
      ).toEqual(FILES.map((file) => `${file} in Resources`));
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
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
  // Every notification is built by the app's receiver, which makes it secret (LockScreenPresentation.kt). With expo's receiver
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
