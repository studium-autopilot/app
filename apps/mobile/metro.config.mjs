/**
 * The default Expo config, plus swaps for the web harness (scripts/web-shot.mjs): web bundles stub `@expo/ui/swift-ui` only for
 * the dead imports in Babel-compiled `widgets/*.tsx` (all app SwiftUI views live in `.ios.tsx` adapters), swap `expo-widgets` so
 * the debug route retains widget layout sources, and wrap the react-native-web APIs the app's calls need (`web-shims/react-native/`).
 * Web and Android bundles share one stand-in for `expo-symbols`, drawing the Material glyph named in `web-shims/materialSymbols.js`.
 * iOS resolves exactly as without this file, and `.wasm` counts as an asset: Skia's WebAssembly for the web (`start/stage/`).
 */
import { createRequire } from "node:module";
import { dirname, join, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { getDefaultConfig } from "expo/metro-config";

const here = dirname(fileURLToPath(import.meta.url));
const shim = (file) => join(here, "web-shims", file);

const config = getDefaultConfig(here);
config.resolver.assetExts.push("wasm");
// On Windows a module runs when it is first needed, not with the script it came in: one import of Reanimated runs hundreds of them,
// and before the first page none of those may hold it up. Phones have their code compiled beforehand and stay as they are.
const transformOptions = config.transformer.getTransformOptions;
config.transformer.getTransformOptions = async (entries, options, dependenciesOf) => {
  const { transform, ...rest } = await transformOptions(entries, options, dependenciesOf);
  return { ...rest, transform: { ...transform, inlineRequires: options.platform === "web" } };
};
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
  "@expo/ui/swift-ui": shim("swift-ui-unused.js"),
  "@expo/ui/swift-ui/modifiers": shim("swift-ui-unused.js"),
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
