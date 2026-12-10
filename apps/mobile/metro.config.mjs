/**
 * The default Expo config, plus swaps for the web harness (scripts/web-shot.mjs): web bundles get stand-ins for
 * `@expo/ui/swift-ui`, which has no web implementation, for `expo-widgets`, whose web stub forgets the widgets' layouts the debug
 * route draws, and for the parts of react-native-web the app's iOS calls need (`web-shims/react-native/`: alerts, action sheets,
 * links, accessibility states, focus and announcements, the end of editing, Dynamic Type, pull to refresh, the switch's thumb). Web and Android
 * bundles get one stand-in for `expo-symbols`, whose view there draws no SF Symbol: the Material one the app's single table names
 * (`web-shims/materialSymbols.js`). iOS resolves exactly as without this file.
 */
import { createRequire } from "node:module";
import { dirname, join, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { getDefaultConfig } from "expo/metro-config";

const here = dirname(fileURLToPath(import.meta.url));
const shim = (file) => join(here, "web-shims", file);

const config = getDefaultConfig(here);
// On web, Babel's react-native-web plugin has already turned `import { Alert } from "react-native"` into the file
// `react-native-web/dist/exports/Alert`, and names it has no file for (ActionSheetIOS) into `react-native-web/dist/index`.
const WEB_STAND_INS = {
  "react-native": shim("react-native/index.js"),
  "react-native-web": shim("react-native/index.js"),
  "react-native-web/dist/index": shim("react-native/index.js"),
  "react-native-web/dist/exports/AccessibilityInfo": shim("react-native/AccessibilityInfo.js"),
  "react-native-web/dist/exports/Alert": shim("react-native/Alert.js"),
  "react-native-web/dist/exports/Linking": shim("react-native/Linking.js"),
  "react-native-web/dist/exports/Pressable": shim("react-native/Pressable.js"),
  "react-native-web/dist/exports/RefreshControl": shim("react-native/RefreshControl.js"),
  "react-native-web/dist/exports/Switch": shim("react-native/Switch.js"),
  "react-native-web/dist/exports/Text": shim("react-native/Text.js"),
  "react-native-web/dist/exports/TextInput": shim("react-native/TextInput.js"),
  "react-native-web/dist/exports/useWindowDimensions": shim("react-native/useWindowDimensions.js"),
  "@expo/ui/swift-ui": shim("swift-ui.js"),
  "@expo/ui/swift-ui/modifiers": shim("swift-ui-modifiers.js"),
  "expo-widgets": shim("expo-widgets.js"),
};
// Web and Android draw the Material glyph for each SF name, with the code points expo-symbols' own view draws with, which its
// package `exports` leave out (Metro would warn and fall back to the path on every bundle).
const symbolsPackage = dirname(createRequire(import.meta.url).resolve("expo-symbols/package.json"));
const SYMBOL_STAND_INS = {
  "expo-symbols": shim("expo-symbols.js"),
  "expo-symbols/build/android/symbols.json": join(symbolsPackage, "build", "android", "symbols.json"),
};
const STAND_INS = { web: { ...WEB_STAND_INS, ...SYMBOL_STAND_INS }, android: SYMBOL_STAND_INS };
// The react-native stand-ins wrap the originals, so their own imports resolve as usual; so does a stand-in's import of the very
// module it stands in for. Metro reuses a name's resolution for the other files of a folder, so another stand-in beside one
// imports it by its path (`./expo-symbols.js`): through the name it could make the stand-in import itself.
const ORIGINALS = shim("react-native") + sep;
const resolveRequest = config.resolver.resolveRequest;
config.resolver.resolveRequest = (context, name, platform) => {
  const standIn = !context.originModulePath.startsWith(ORIGINALS) ? STAND_INS[platform]?.[name] : undefined;
  if (standIn && standIn !== context.originModulePath) return { type: "sourceFile", filePath: standIn };
  return (resolveRequest ?? context.resolveRequest)(context, name, platform);
};

export default config;
