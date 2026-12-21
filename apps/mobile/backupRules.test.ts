/**
 * Android's backup rules (`plugins/android/withBackupRules.js`, docs/app-data.md › Android's backup): Google's backup, only where
 * it is end-to-end encrypted, and a device transfer take the database and its log alone, in both syntaxes; expo-secure-store's own
 * rules, which would take every shared preference, stay off.
 */
import { mkdtempSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { ExpoConfig } from "expo/config";
import { describe, expect, it } from "vitest";
import config from "./app.config";

const PLUGIN = "./plugins/android/withBackupRules";

// A CommonJS config plugin, as Expo loads it.
const withBackupRules = createRequire(import.meta.url)(`${PLUGIN}.js`) as {
  (config: ExpoConfig): ExpoConfig & { mods: { android: { manifest: Mod<Manifest>; dangerous: Mod<unknown> } } };
  backupRules: () => Record<string, string>;
};
type Mod<T> = (config: unknown) => Promise<{ modResults: T }>;
type Manifest = { manifest: { application: { $: Record<string, string> }[] } };

/** The database `data/expoDb.ts` opens, with its write-ahead log, in expo-sqlite's folder of the app's files. */
const DATABASE = /const DATABASE_NAME = "([^"]+)"/.exec(
  readFileSync(join(__dirname, "src/data/expoDb.ts"), "utf8"),
)?.[1];
const FILES = [`SQLite/${DATABASE}`, `SQLite/${DATABASE}-wal`];

const rules = withBackupRules.backupRules();

/** The `<include>`s inside `section` of `xml` (the whole file without one), each as "domain:path" with its flags. */
function includes(xml: string, section?: string): { file: string; flags: string | null }[] {
  const body = section ? (new RegExp(`<${section}[^>]*>([\\s\\S]*?)</${section}>`).exec(xml)?.[1] ?? "") : xml;
  expect(body).not.toMatch(/<exclude/);
  return [...body.matchAll(/<include ([^>]*)\/>/g)].map(([, attributes]) => {
    const attribute = (name: string) => new RegExp(`${name}="([^"]*)"`).exec(attributes ?? "")?.[1] ?? null;
    return { file: `${attribute("domain")}:${attribute("path")}`, flags: attribute("requireFlags") };
  });
}

const files = (list: { file: string }[]) => list.map((one) => one.file).sort();
const database = FILES.map((path) => `file:${path}`).sort();

describe("Android's backup rules", () => {
  it("are the app's: the plugin runs, expo-secure-store's own rules are off", () => {
    const plugins = config.plugins ?? [];
    expect(plugins).toContain(PLUGIN);
    expect(plugins).toContainEqual(["expo-secure-store", { configureAndroidBackup: false }]);
    expect(plugins).not.toContain("expo-secure-store");
    // Expo runs a later-registered manifest step first: registered before every library, this one has the last word.
    const first = plugins.findIndex(
      (plugin) => !(typeof plugin === "string" && plugin.startsWith("./plugins/android/")),
    );
    expect(plugins.indexOf(PLUGIN)).toBeLessThan(first);
  });

  it("point the manifest at the app's two rules files, over whatever a library wrote", async () => {
    const secureStore = {
      "android:fullBackupContent": "@xml/secure_store_backup_rules",
      "android:dataExtractionRules": "@xml/secure_store_data_extraction_rules",
    };
    const manifest: Manifest = {
      manifest: {
        application: [{ $: { "android:name": ".MainApplication", "android:allowBackup": "false", ...secureStore } }],
      },
    };
    const modRequest = {
      platform: "android",
      modName: "manifest",
      projectRoot: ".",
      nextMod: async (next: unknown) => next,
    };
    const { modResults } = await withBackupRules(config).mods.android.manifest({
      ...config,
      modResults: manifest,
      modRequest,
    });
    expect(modResults.manifest.application[0]?.$).toEqual({
      "android:name": ".MainApplication",
      "android:allowBackup": "true",
      "android:fullBackupContent": "@xml/sa_backup_rules",
      "android:dataExtractionRules": "@xml/sa_data_extraction_rules",
    });
  });

  it("from Android 12 on take the database and its log only, to Google only end-to-end encrypted, and the same in a transfer", () => {
    const xml = rules["xml/sa_data_extraction_rules.xml"] ?? "";
    expect(xml).toMatch(/<cloud-backup disableIfNoEncryptionCapabilities="true">/);
    expect(files(includes(xml, "cloud-backup"))).toEqual(database);
    expect(files(includes(xml, "device-transfer"))).toEqual(database);
    expect(includes(xml).every((one) => one.flags === null)).toBe(true);
  });

  it("on Android 9 to 11 say the same: each file only with client-side encryption or in a device transfer", () => {
    const list = includes(rules["xml-v28/sa_backup_rules.xml"] ?? "");
    for (const flag of ["clientSideEncryption", "deviceToDeviceTransfer"]) {
      expect(files(list.filter((one) => one.flags === flag))).toEqual(database);
    }
    expect(list).toHaveLength(2 * FILES.length);
  });

  it("on Android 7 and 8, which can't ask for encryption, take nothing", () => {
    const list = includes(rules["xml/sa_backup_rules.xml"] ?? "");
    expect(list).toHaveLength(1);
    expect(list[0]?.file).not.toMatch(/^file:SQLite\//);
  });

  it("are written where the manifest finds them at prebuild", async () => {
    const root = mkdtempSync(join(tmpdir(), "sa-backup-"));
    const modRequest = {
      platform: "android",
      modName: "dangerous",
      projectRoot: root,
      platformProjectRoot: root,
      nextMod: async (next: unknown) => next,
    };
    await withBackupRules(config).mods.android.dangerous({ ...config, modResults: {}, modRequest });
    for (const [path, contents] of Object.entries(rules)) {
      expect(readFileSync(join(root, "app/src/main/res", path), "utf8")).toBe(contents);
    }
  });
});
