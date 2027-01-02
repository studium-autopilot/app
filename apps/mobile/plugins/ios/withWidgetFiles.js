/**
 * The files the widget extension needs besides expo-widgets' own:
 * - Its own privacy manifest: App Store Connect checks every binary in the app (ITMS-91053), and the extension reads its timelines
 *   from the App Group's user defaults. Nothing is collected or tracked.
 * - The display serif (`DISPLAY_FONT`) for the widgets' large line. iOS draws widgets in the extension's own process, which knows
 *   no font the app loads: without its own copy, named in its Info.plist, the line came out in a system font.
 *
 * It has to run after expo-widgets made the target. Expo runs Xcode-project steps in the reverse order of registration, so
 * `app.config.ts` lists this plugin before expo-widgets.
 *
 * A file of its own, not a function in `app.config.ts`: @expo/fingerprint hashes the plugin files a config names and sees nothing
 * of a function in it, so a change there reached neither the record of a release nor the simulator's kept native part.
 * `fingerprint.config.js` adds the font, which this file only names.
 */
// Expo loads config plugins with require(), so this file is CommonJS and runs in Node.
/* global require, module */
// eslint-disable-next-line @typescript-eslint/no-require-imports -- a CommonJS config plugin, see above
const { withXcodeProject } = require("expo/config-plugins");
// eslint-disable-next-line @typescript-eslint/no-require-imports -- as above
const { copyFileSync, readFileSync, writeFileSync } = require("node:fs");
// eslint-disable-next-line @typescript-eslint/no-require-imports -- as above
const { join } = require("node:path");

/** expo-widgets' name for the widget extension's target and folder. */
const TARGET = "ExpoWidgetsTarget";

const PRIVACY = "PrivacyInfo.xcprivacy";
const PRIVACY_MANIFEST = `<?xml version="1.0" encoding="UTF-8"?>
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

const FONT = "VollkornLF-Medium.ttf";

/** The extension's Info.plist, as expo-widgets wrote it or kept it from the last prebuild, with the font named in it once. */
function nameFont(path) {
  const plist = readFileSync(path, "utf8");
  if (plist.includes("UIAppFonts")) return;
  const end = plist.lastIndexOf("</dict>");
  if (end < 0) throw new Error(`${path}: no <dict> to name the widgets' font in`);
  const fonts = `  <key>UIAppFonts</key>\n  <array><string>${FONT}</string></array>\n`;
  writeFileSync(path, plist.slice(0, end) + fonts + plist.slice(end));
}

/** The extension's own Resources phase: the library's lookup falls back to the app's, which would then copy the files twice. */
function resources(project, target) {
  const phases = project.hash.project.objects.PBXResourcesBuildPhase ?? {};
  const { buildPhases } = project.pbxNativeTargetSection()[target];
  return buildPhases.map(({ value }) => phases[value]).find((phase) => typeof phase === "object");
}

function withWidgetFiles(config) {
  return withXcodeProject(config, (config) => {
    const project = config.modResults;
    const { projectRoot, platformProjectRoot } = config.modRequest;
    const target = project.findTargetKey(TARGET);
    const group = project.findPBXGroupKey({ name: TARGET });
    if (!target || !group) throw new Error(`Xcode project: no ${TARGET} target to give its files`);
    const folder = join(platformProjectRoot, TARGET);
    writeFileSync(join(folder, PRIVACY), PRIVACY_MANIFEST);
    copyFileSync(join(projectRoot, "assets/fonts", FONT), join(folder, FONT));
    nameFont(join(folder, "Info.plist"));
    if (!resources(project, target)) project.addBuildPhase([], "PBXResourcesBuildPhase", "Resources", target);
    for (const file of [PRIVACY, FONT]) {
      if (!resources(project, target).files.some(({ comment }) => comment?.startsWith(file)))
        project.addResourceFile(file, { target }, group);
    }
    return config;
  });
}

module.exports = withWidgetFiles;
