/**
 * What the widget extension gets besides expo-widgets' own files (`plugins/ios/withWidgetFiles.js`). iOS draws the widgets in the
 * extension's own process: without its own copy of the serif their large line fell back to a system font, which no page of the
 * app showed (02.01.).
 */
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { gunzipSync } from "node:zlib";
import { expect, it } from "vitest";
import config from "./app.config";

const require = createRequire(import.meta.url);

const OURS = "./plugins/ios/withWidgetFiles";
const FILES = ["PrivacyInfo.xcprivacy", "VollkornLF-Medium.ttf"];
interface Project {
  parseSync(): Project;
  findTargetKey(name: string): string;
  pbxNativeTargetSection(): Record<string, { buildPhases: { value: string }[] }>;
  hash: { project: { objects: { PBXResourcesBuildPhase: Record<string, { files: { comment: string }[] }> } } };
}
type Mod<T> = (config: unknown) => Promise<{ modResults: T }>;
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

it("the widget extension holds the display serif, names it in its Info.plist and copies each file once, also after a second prebuild", async () => {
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
