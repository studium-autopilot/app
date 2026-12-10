import { builtinModules } from "node:module";
import js from "@eslint/js";
import globals from "globals";
import reactHooks from "eslint-plugin-react-hooks";
import tseslint from "typescript-eslint";
import studium from "./scripts/eslint/studium.mjs";

/**
 * Packages run on Hermes and must behave the same in Node tests and on the phone: no locale-dependent formatting or
 * collation, no Node or React Native APIs, and time only through `core/time` (Europe/Berlin wall time, injected clock).
 */
const DATE_SYNTAX = [
  { selector: "NewExpression[callee.name='Date']", message: "Dates go through core/time (IsoDate, Berlin wall time)." },
  // `Date()` called without `new` is today's date as text in the device's zone.
  { selector: "CallExpression[callee.name='Date']", message: "Dates go through core/time (IsoDate, Berlin wall time)." },
  { selector: "MemberExpression[object.name='Date'][property.name=/^(now|parse)$/]", message: "Use the injected Clock and core/time." },
  // The same through the global object, which the rules above don't see.
  {
    selector: "MemberExpression[object.name=/^(globalThis|global|window|self)$/][property.name='Date']",
    message: "Dates go through core/time and the injected Clock, also when reached through the global object.",
  },
];
const LOCALE_SYNTAX = [
  { selector: "MemberExpression[property.name=/^toLocale/]", message: "Locale formatting differs between Node and Hermes; the app writes the text." },
  { selector: "MemberExpression[property.name='localeCompare']", message: "Collation follows the device; use core/sources/order." },
];
/** Every module Node itself provides (fs, path, worker_threads, …), each also under `node:` (the pattern below). */
/** A `redirectTo` that names no route: no value, `{undefined}`, `{null}`, or an empty string in either form. */
const NO_TARGET = [
  ":not([value])",
  "[value.type='JSXExpressionContainer'][value.expression.type='Identifier'][value.expression.name='undefined']",
  "[value.type='JSXExpressionContainer'][value.expression.type='Literal'][value.expression.raw='null']",
  "[value.type='JSXExpressionContainer'][value.expression.type='Literal'][value.expression.raw=/^(''|\"\")$/]",
  "[value.type='Literal'][value.raw=/^(''|\"\")$/]",
];
const NODE_BUILTINS = builtinModules.filter((name) => !name.startsWith("_") && !name.startsWith("node:"));
/** What no package's code reads from the platform. */
const PACKAGE_GLOBALS = [
  { name: "Intl", message: "Locale data differs between Node and Hermes; the app formats text." },
  { name: "Buffer", message: "Node only; use Uint8Array." },
  { name: "process", message: "Node only; pass configuration in." },
];
/** The platform's crypto, codecs and compression, which the sync relay's code takes from `RelayPlatform` instead. */
const RELAY_PLATFORM = ["crypto", "TextEncoder", "TextDecoder", "CompressionStream", "DecompressionStream", "atob", "btoa"];
const relayPlatformMessage = (name) =>
  `packages/relay runs on every device kind and in the Worker: take ${name}'s work from the RelayPlatform passed in (platform.crypto, utf8Encode, utf8Decode, gzip, gunzip; the server's deps.platform), or move this code into a testing/ folder if only tests need it.`;
/**
 * What the app's code outside tests may not import (`scripts/eslint/imports.test.mjs`): a `testing/` folder's helpers, one of
 * which casts a plain transaction to `SyncedTx` (`data/testing/syncedTx.ts`); and `mergeWrite`, the transaction of a sync's
 * merge, outside `services/sync` (docs/sync.md › Merge).
 */
const TESTING_IMPORT = { regex: "(^|/)testing/", message: "Only tests and testing/ folders import test helpers: data/testing/syncedTx.ts casts a plain transaction to SyncedTx." };
const MERGE_IMPORT = {
  regex: "(^|/)rowWrite$",
  importNames: ["mergeWrite"],
  message: "Only a sync's merge (services/sync) writes in mergeWrite's transaction; the student's writes take writeRows, writeEvent or syncedWrite.",
};

export default tseslint.config(
  {
    ignores: [
      "**/node_modules/**",
      "**/dist/**",
      "**/.expo/**",
      // `wrangler dev` bundles the connector Worker into its own build folder.
      "**/.wrangler/**",
      "apps/mobile/ios/**",
      "apps/mobile/android/**",
      // Gradle's output of a native module's Android build, and of `./gradlew test` in its `jvm-test/` (HTML test reports with JS).
      "apps/mobile/modules/*/android/**/build/**",
      "apps/mobile/modules/*/android/**/.gradle/**",
      "**/*.d.ts",
      "**/*.tsbuildinfo",
      "artifacts/**",
    ],
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    languageOptions: { globals: { ...globals.es2022 } },
    plugins: { studium },
    rules: {
      "@typescript-eslint/no-unused-vars": ["error", { argsIgnorePattern: "^_", varsIgnorePattern: "^_" }],
      "@typescript-eslint/consistent-type-imports": "error",
      // AGENTS.md rule 1, one concept per file, for every file the lint reads, tests and scripts too. Blank lines and comments of
      // any kind don't count (`skipComments`). A file over it holds more than one concept: split it by concept, never at the
      // line; no file and no path is exempt, and `studium/no-disable-max-lines` rejects every comment that would switch it off.
      "max-lines": ["error", { max: 300, skipBlankLines: true, skipComments: true }],
      "studium/no-disable-max-lines": "error",
    },
  },
  {
    files: ["apps/mobile/**/*.{ts,tsx}"],
    languageOptions: { globals: { ...globals.browser } },
    plugins: { "react-hooks": reactHooks },
    rules: { "react-hooks/rules-of-hooks": "error", "react-hooks/exhaustive-deps": "error" },
  },
  {
    // Before the store is ready `onboarded` reads false. A guard without a target let expo-router fall back to the first
    // unguarded route, and a cold start stayed on the Uni-Login sheet instead of Heute.
    files: ["apps/mobile/app/**/*.tsx"],
    rules: {
      "no-restricted-syntax": [
        "error",
        {
          selector: "JSXOpeningElement[name.property.name='Protected']:not(:has(JSXAttribute[name.name='redirectTo']))",
          message: "Give every Protected group a redirectTo; without one expo-router falls back to the first unguarded route.",
        },
        {
          // `redirectTo={undefined}` (or null, or an empty string) is no target either.
          selector: `JSXOpeningElement[name.property.name='Protected'] > JSXAttribute[name.name='redirectTo']:matches(${NO_TARGET.join(", ")})`,
          message: "Give every Protected group a redirectTo; without one expo-router falls back to the first unguarded route.",
        },
      ],
    },
  },
  {
    // The app's German text: a counted noun goes through `count`, parts joined by " · " through `joinParts` (both in
    // `src/ui/words.ts`, imported from `src/ui/format.ts`). Hand-built ones said "1 Termine" and left "Üben · " dangling; `scripts/eslint/studium.mjs`.
    files: ["apps/mobile/{app,src,widgets}/**/*.{ts,tsx}"],
    ignores: ["**/*.test.ts"],
    languageOptions: { parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname } },
    plugins: { studium },
    rules: { "studium/counted-noun": "error", "studium/meta-line": "error" },
  },
  {
    // Corner radii are tokens, and a shape inside another follows its curve (`concentric`): docs/design.md › Corners. The widgets
    // are drawn by the widget extension's own build, so a change there needs a new binary; they keep their numbers for now.
    files: ["apps/mobile/{app,src}/**/*.{ts,tsx}"],
    ignores: ["apps/mobile/src/ui/radius.ts"],
    plugins: { studium },
    rules: { "studium/radius-token": "error" },
  },
  {
    // iOS's action sheet throws on Android and its text prompt does nothing there: both only through `ui/actionSheet.ts` and
    // `ui/prompt.ts`, whose Android files draw the app's own (`scripts/eslint/dialogs.mjs`). Every file the lint reads.
    files: ["**/*.{js,mjs,cjs,ts,tsx}"],
    ignores: ["apps/mobile/src/ui/actionSheet.ts", "apps/mobile/src/ui/prompt.ts"],
    plugins: { studium },
    rules: { "studium/system-dialogs": "error" },
  },
  {
    // A synced write takes its stamp inside its transaction, after any merge queued before it, and builds on the rows as stored
    // there, never on the runtime's copies (`services/rowWrite.ts`, docs/sync.md › Merge; `scripts/eslint/stamp.mjs`,
    // `stored.mjs`). Tests set stamps up by hand. The screens in app/ too: a write there is as much a synced write.
    files: ["apps/mobile/{app,src}/**/*.{ts,tsx}"],
    ignores: ["**/*.test.ts", "**/*.test.tsx", "apps/mobile/{app,src}/**/testing/**"],
    plugins: { studium },
    rules: { "studium/stamp-in-transaction": "error", "studium/write-from-stored": "error" },
  },
  {
    files: ["apps/mobile/{app,src}/**/*.{ts,tsx}"],
    ignores: ["**/*.test.ts", "**/*.test.tsx", "apps/mobile/src/**/testing/**", "apps/mobile/src/services/sync/**"],
    rules: { "no-restricted-imports": ["error", { patterns: [TESTING_IMPORT, MERGE_IMPORT] }] },
  },
  {
    files: ["apps/mobile/src/services/sync/**/*.{ts,tsx}"],
    ignores: ["**/*.test.ts", "apps/mobile/src/**/testing/**"],
    rules: { "no-restricted-imports": ["error", { patterns: [TESTING_IMPORT] }] },
  },
  {
    // Only rowWrite.ts makes the transaction synced writes and stamps take (`data/syncedTx.ts`, `scripts/eslint/syncedTx.mjs`).
    files: ["apps/mobile/{app,src}/**/*.{ts,tsx}"],
    ignores: ["**/*.test.ts", "**/*.test.tsx", "apps/mobile/{app,src}/**/testing/**", "apps/mobile/src/services/rowWrite.ts"],
    plugins: { studium },
    rules: { "studium/synced-tx": "error" },
  },
  {
    // The Windows app's main process, preload and scripts run in Electron's Node (docs/desktop.md).
    files: ["apps/desktop/**/*.{ts,mjs}"],
    languageOptions: { globals: { ...globals.node } },
  },
  {
    files: ["**/*.config.{js,mjs,cjs,ts}", "scripts/**", "apps/connector/scripts/**", "apps/connector/evals/**", "**/tools/**"],
    languageOptions: { globals: { ...globals.node } },
  },
  {
    files: ["packages/*/src/**/*.ts"],
    ignores: ["**/*.test.ts", "**/*.bench.ts"],
    rules: {
      "no-restricted-globals": ["error", ...PACKAGE_GLOBALS],
      "no-restricted-imports": [
        "error",
        {
          paths: NODE_BUILTINS.map((name) => ({ name, message: "Packages run on Hermes: no Node APIs." })),
          patterns: [
            { group: ["node:*"], message: "Packages run on Hermes: no Node APIs." },
            { group: ["react-native", "react-native/*", "expo", "expo-*", "@expo/*"], message: "Only the app touches native modules." },
          ],
        },
      ],
      "no-restricted-syntax": ["error", ...DATE_SYNTAX, ...LOCALE_SYNTAX],
    },
  },
  {
    // The connector's tests type-check with Node's types; its source reaches the platform only through `Platform` and `HttpRequest`.
    files: ["packages/connector/src/**/*.ts"],
    ignores: ["**/*.test.ts", "**/*.bench.ts", "packages/connector/src/**/testing.ts"],
    rules: {
      "no-restricted-globals": [
        "error",
        ...["Intl", "Buffer", "process", "URL", "fetch", "Request", "Response", "Headers", "TextEncoder", "TextDecoder", "crypto", "CompressionStream",
          "DecompressionStream", "atob", "btoa", "console", "setTimeout"].map((name) => ({ name, message: "The connector reaches the platform only through Platform, HttpRequest and its injected dependencies." })),
      ],
    },
  },
  {
    // The sync relay's code runs on every device kind and in the Worker, whose crypto, codecs and streams differ (Hermes and
    // expo-crypto, Node, Electron, workerd): it reaches them only through what it is passed. Its tests and testing/ helpers
    // run in Node and use the globals freely (`scripts/eslint/relayGlobals.test.mjs`).
    files: ["packages/relay/src/**/*.ts"],
    ignores: ["**/*.test.ts", "**/*.bench.ts", "packages/relay/src/**/testing/**"],
    rules: {
      "no-restricted-globals": ["error", ...PACKAGE_GLOBALS, ...RELAY_PLATFORM.map((name) => ({ name, message: relayPlatformMessage(name) }))],
      "no-restricted-properties": ["error", ...RELAY_PLATFORM.map((property) => ({ object: "globalThis", property, message: relayPlatformMessage(property) }))],
    },
  },
  {
    files: ["packages/core/src/time/**/*.ts"],
    ignores: ["**/*.test.ts"],
    rules: { "no-restricted-syntax": ["error", ...LOCALE_SYNTAX] },
  },
);
