import { builtinModules } from "node:module";
import js from "@eslint/js";
import globals from "globals";
import reactHooks from "eslint-plugin-react-hooks";
import tseslint from "typescript-eslint";

/**
 * Packages run on Hermes and must behave the same in Node tests and on the phone: no locale-dependent formatting or
 * collation, no Node or React Native APIs, and time only through `core/time` (Europe/Berlin wall time, injected clock).
 */
const DATE_SYNTAX = [
  { selector: "NewExpression[callee.name='Date']", message: "Dates go through core/time (IsoDate, Berlin wall time)." },
  {
    selector: "CallExpression[callee.name='Date']",
    message: "Dates go through core/time (IsoDate, Berlin wall time).",
  },
  {
    selector: "MemberExpression[object.name='Date'][property.name=/^(now|parse)$/]",
    message: "Use the injected Clock and core/time.",
  },
  {
    selector: "MemberExpression[object.name=/^(globalThis|global|window|self)$/][property.name='Date']",
    message: "Dates go through core/time and the injected Clock, also when reached through the global object.",
  },
];
const LOCALE_SYNTAX = [
  {
    selector: "MemberExpression[property.name=/^toLocale/]",
    message: "Locale formatting differs between Node and Hermes; the app writes the text.",
  },
  {
    selector: "MemberExpression[property.name='localeCompare']",
    message: "Collation follows the device; use core/sources/order.",
  },
];
const NO_TARGET = [
  ":not([value])",
  "[value.type='JSXExpressionContainer'][value.expression.type='Identifier'][value.expression.name='undefined']",
  "[value.type='JSXExpressionContainer'][value.expression.type='Literal'][value.expression.raw='null']",
  "[value.type='JSXExpressionContainer'][value.expression.type='Literal'][value.expression.raw=/^(''|\"\")$/]",
  "[value.type='Literal'][value.raw=/^(''|\"\")$/]",
];
const NODE_BUILTINS = builtinModules.filter((name) => !name.startsWith("_") && !name.startsWith("node:"));
const PACKAGE_GLOBALS = [
  { name: "Intl", message: "Locale data differs between Node and Hermes; the app formats text." },
  { name: "Buffer", message: "Node only; use Uint8Array." },
  { name: "process", message: "Node only; pass configuration in." },
];
const RELAY_PLATFORM = [
  "crypto",
  "TextEncoder",
  "TextDecoder",
  "CompressionStream",
  "DecompressionStream",
  "atob",
  "btoa",
];
const relayPlatformMessage = (name) =>
  `packages/relay runs on every device kind and in the Worker: take ${name}'s work from the RelayPlatform passed in, or move this code into a testing/ folder if only tests need it.`;

const TESTING_IMPORT = {
  regex: "(^|/)testing/",
  message:
    "Only tests and testing/ folders import test helpers: data/testing/syncedTx.ts casts a plain transaction to SyncedTx.",
};
const MERGE_IMPORT = {
  regex: "(^|/)rowWrite$",
  importNames: ["mergeWrite"],
  message:
    "Only a sync's merge (services/sync) writes in mergeWrite's transaction; the student's writes take writeRows, writeEvent or syncedWrite.",
};
const ACTION_SHEET_IMPORT = {
  name: "react-native",
  importNames: ["ActionSheetIOS"],
  message: "ActionSheetIOS throws on Android: use showActionSheet from apps/mobile/src/ui/actionSheet.ts.",
};

export default tseslint.config(
  {
    ignores: [
      "**/node_modules/**",
      "**/dist/**",
      "**/.expo/**",
      "**/.wrangler/**",
      "apps/mobile/ios/**",
      "apps/mobile/android/**",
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
    rules: {
      "@typescript-eslint/no-unused-vars": ["error", { argsIgnorePattern: "^_", varsIgnorePattern: "^_" }],
      "@typescript-eslint/consistent-type-imports": "error",
      "max-lines": ["error", { max: 300, skipBlankLines: true, skipComments: true }],
    },
  },
  {
    files: ["apps/mobile/**/*.{ts,tsx}"],
    languageOptions: { globals: { ...globals.browser } },
    plugins: { "react-hooks": reactHooks },
    rules: { "react-hooks/rules-of-hooks": "error", "react-hooks/exhaustive-deps": "error" },
  },
  {
    // A Protected group without a target lets expo-router fall back to the first unguarded route on cold start.
    files: ["apps/mobile/app/**/*.tsx"],
    rules: {
      "no-restricted-syntax": [
        "error",
        {
          selector: "JSXOpeningElement[name.property.name='Protected']:not(:has(JSXAttribute[name.name='redirectTo']))",
          message:
            "Give every Protected group a redirectTo; without one expo-router falls back to the first unguarded route.",
        },
        {
          selector: `JSXOpeningElement[name.property.name='Protected'] > JSXAttribute[name.name='redirectTo']:matches(${NO_TARGET.join(", ")})`,
          message:
            "Give every Protected group a redirectTo; without one expo-router falls back to the first unguarded route.",
        },
      ],
    },
  },
  {
    files: ["apps/mobile/{app,src}/**/*.{ts,tsx}"],
    ignores: [
      "**/*.test.ts",
      "**/*.test.tsx",
      "apps/mobile/src/**/testing/**",
      "apps/mobile/src/services/sync/**",
      "apps/mobile/src/ui/actionSheet.ts",
    ],
    rules: {
      "no-restricted-imports": ["error", { paths: [ACTION_SHEET_IMPORT], patterns: [TESTING_IMPORT, MERGE_IMPORT] }],
    },
  },
  {
    files: ["apps/mobile/src/services/sync/**/*.{ts,tsx}"],
    ignores: ["**/*.test.ts", "apps/mobile/src/**/testing/**"],
    rules: { "no-restricted-imports": ["error", { paths: [ACTION_SHEET_IMPORT], patterns: [TESTING_IMPORT] }] },
  },
  {
    files: ["apps/mobile/{app,src}/**/*.{ts,tsx}"],
    ignores: ["**/*.test.ts", "**/*.test.tsx", "apps/mobile/src/ui/prompt.ts"],
    rules: {
      "no-restricted-properties": [
        "error",
        {
          object: "Alert",
          property: "prompt",
          message: "Alert.prompt does nothing on Android: use showPrompt from apps/mobile/src/ui/prompt.ts.",
        },
      ],
    },
  },
  {
    files: ["apps/desktop/**/*.{ts,mjs}"],
    languageOptions: { globals: { ...globals.node } },
  },
  {
    files: [
      "**/*.config.{js,mjs,cjs,ts}",
      "scripts/**",
      "apps/connector/scripts/**",
      "apps/connector/evals/**",
      "**/tools/**",
    ],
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
            {
              group: ["react-native", "react-native/*", "expo", "expo-*", "@expo/*"],
              message: "Only the app touches native modules.",
            },
          ],
        },
      ],
      "no-restricted-syntax": ["error", ...DATE_SYNTAX, ...LOCALE_SYNTAX],
    },
  },
  {
    files: ["packages/connector/src/**/*.ts"],
    ignores: ["**/*.test.ts", "**/*.bench.ts", "packages/connector/src/**/testing.ts"],
    rules: {
      "no-restricted-globals": [
        "error",
        ...[
          "Intl",
          "Buffer",
          "process",
          "URL",
          "fetch",
          "Request",
          "Response",
          "Headers",
          "TextEncoder",
          "TextDecoder",
          "crypto",
          "CompressionStream",
          "DecompressionStream",
          "atob",
          "btoa",
          "console",
          "setTimeout",
        ].map((name) => ({
          name,
          message:
            "The connector reaches the platform only through Platform, HttpRequest and its injected dependencies.",
        })),
      ],
    },
  },
  {
    files: ["packages/relay/src/**/*.ts"],
    ignores: ["**/*.test.ts", "**/*.bench.ts", "packages/relay/src/**/testing/**"],
    rules: {
      "no-restricted-globals": [
        "error",
        ...PACKAGE_GLOBALS,
        ...RELAY_PLATFORM.map((name) => ({ name, message: relayPlatformMessage(name) })),
      ],
      "no-restricted-properties": [
        "error",
        ...RELAY_PLATFORM.map((property) => ({
          object: "globalThis",
          property,
          message: relayPlatformMessage(property),
        })),
      ],
    },
  },
  {
    files: ["packages/core/src/time/**/*.ts"],
    ignores: ["**/*.test.ts"],
    rules: { "no-restricted-syntax": ["error", ...LOCALE_SYNTAX] },
  },
);
