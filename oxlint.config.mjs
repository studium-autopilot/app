import { builtinModules } from "node:module";
import { createMobileUiConfig } from "./eslint-plugin-studium/config.mjs";
import { APP_BOUNDARY_OVERRIDES } from "./scripts/oxlint-app-boundaries.mjs";
import { APP_TEXT_OVERRIDES } from "./scripts/oxlint-app-text.mjs";

// Single linter config (Rust `oxlint` + local AST `jsPlugins` in scripts/oxlint-guardrails.mjs & eslint-plugin-studium).
// Enforces all JS/TS/React-Hooks recommended rules, `max-lines: 300`, mobile component-library boundaries & tokens,
// Hermes purity, sync transaction boundaries, cross-platform dialog rules, and expo-router `Protected` `redirectTo`.
const asErrors = (names) => Object.fromEntries(names.map((name) => [name, "error"]));

const STANDARD_RULES = asErrors([
  "eslint/for-direction",
  "eslint/no-array-constructor",
  "eslint/no-async-promise-executor",
  "eslint/no-case-declarations",
  "eslint/no-compare-neg-zero",
  "eslint/no-cond-assign",
  "eslint/no-constant-binary-expression",
  "eslint/no-constant-condition",
  "eslint/no-control-regex",
  "eslint/no-debugger",
  "eslint/no-delete-var",
  "eslint/no-dupe-else-if",
  "eslint/no-duplicate-case",
  "eslint/no-empty",
  "eslint/no-empty-character-class",
  "eslint/no-empty-pattern",
  "eslint/no-empty-static-block",
  "eslint/no-ex-assign",
  "eslint/no-extra-boolean-cast",
  "eslint/no-fallthrough",
  "eslint/no-global-assign",
  "eslint/no-invalid-regexp",
  "eslint/no-irregular-whitespace",
  "eslint/no-loss-of-precision",
  "eslint/no-misleading-character-class",
  "eslint/no-nonoctal-decimal-escape",
  "eslint/no-prototype-builtins",
  "eslint/no-regex-spaces",
  "eslint/no-self-assign",
  "eslint/no-shadow-restricted-names",
  "eslint/no-sparse-arrays",
  "eslint/no-unassigned-vars",
  "eslint/no-unexpected-multiline",
  "eslint/no-unsafe-finally",
  "eslint/no-unsafe-optional-chaining",
  "eslint/no-unused-expressions",
  "eslint/no-unused-labels",
  "eslint/no-unused-private-class-members",
  "eslint/no-useless-assignment",
  "eslint/no-useless-backreference",
  "eslint/no-useless-catch",
  "eslint/no-useless-escape",
  "eslint/preserve-caught-error",
  "eslint/require-yield",
  "eslint/use-isnan",
  "eslint/valid-typeof",
  "typescript/ban-ts-comment",
  "typescript/consistent-type-imports",
  "typescript/no-duplicate-enum-values",
  "typescript/no-empty-object-type",
  "typescript/no-explicit-any",
  "typescript/no-extra-non-null-assertion",
  "typescript/no-misused-new",
  "typescript/no-namespace",
  "typescript/no-non-null-asserted-optional-chain",
  "typescript/no-require-imports",
  "typescript/no-this-alias",
  "typescript/no-unnecessary-type-constraint",
  "typescript/no-unsafe-declaration-merging",
  "typescript/no-unsafe-function-type",
  "typescript/no-wrapper-object-types",
  "typescript/prefer-as-const",
  "typescript/prefer-namespace-keyword",
  "typescript/triple-slash-reference",
]);

const NODE_BUILTINS = builtinModules.filter((name) => !name.startsWith("_") && !name.startsWith("node:"));
const PACKAGE_GLOBALS = [
  { name: "Intl", message: "Locale data differs between Node and Hermes; the app formats text." },
  { name: "Buffer", message: "Node only; use Uint8Array." },
  { name: "process", message: "Node only; pass configuration in." },
];
const CONNECTOR_GLOBALS = [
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
  message: "The connector reaches the platform only through Platform, HttpRequest and its injected dependencies.",
}));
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
const ALERT_PROMPT_PROPERTY = {
  object: "Alert",
  property: "prompt",
  message: "Alert.prompt does nothing on Android: use showPrompt from apps/mobile/src/ui.",
};

export default {
  plugins: ["eslint", "typescript", "react"],
  jsPlugins: ["./scripts/oxlint-guardrails.mjs", { name: "studium", specifier: "./eslint-plugin-studium/index.mjs" }],
  categories: {
    correctness: "off",
    suspicious: "off",
    pedantic: "off",
    perf: "off",
    style: "off",
    restriction: "off",
    nursery: "off",
  },
  env: { es2022: true },
  ignorePatterns: [
    "**/node_modules/**",
    "**/dist/**",
    "**/.expo/**",
    "**/.wrangler/**",
    "**/.turbo/**",
    "apps/mobile/ios/**",
    "apps/mobile/android/**",
    "apps/mobile/modules/*/android/**/build/**",
    "apps/mobile/modules/*/android/**/.gradle/**",
    "**/*.d.ts",
    "**/*.tsbuildinfo",
    "artifacts/**",
  ],
  rules: {
    ...STANDARD_RULES,
    "eslint/max-lines": ["error", { max: 300, skipBlankLines: true, skipComments: true }],
    "eslint/no-unused-vars": ["error", { argsIgnorePattern: "^_", varsIgnorePattern: "^_" }],
  },
  overrides: [
    {
      files: ["**/*.{ts,tsx,mts,cts}"],
      rules: asErrors(["eslint/no-var", "eslint/prefer-const", "eslint/prefer-rest-params", "eslint/prefer-spread"]),
    },
    {
      files: ["**/*.{js,mjs,cjs}"],
      rules: asErrors([
        "eslint/constructor-super",
        "eslint/getter-return",
        "eslint/no-class-assign",
        "eslint/no-const-assign",
        "eslint/no-dupe-class-members",
        "eslint/no-dupe-keys",
        "eslint/no-func-assign",
        "eslint/no-import-assign",
        "eslint/no-new-native-nonconstructor",
        "eslint/no-obj-calls",
        "eslint/no-redeclare",
        "eslint/no-setter-return",
        "eslint/no-this-before-super",
        "eslint/no-undef",
        "eslint/no-unreachable",
        "eslint/no-unsafe-negation",
        "eslint/no-with",
      ]),
    },
    {
      files: ["apps/mobile/**/*.{ts,tsx}"],
      env: { browser: true },
      rules: { "react/rules-of-hooks": "error", "react/exhaustive-deps": "error" },
    },
    ...createMobileUiConfig({ testing: TESTING_IMPORT, merge: MERGE_IMPORT }),
    { files: ["apps/mobile/app/**/*.tsx"], rules: { "sa/protected-redirect-to": "error" } },
    {
      files: ["apps/mobile/{app,src}/**/*.{ts,tsx}"],
      rules: { "eslint/no-restricted-properties": ["error", ALERT_PROMPT_PROPERTY] },
    },
    { files: ["apps/mobile/src/ui/chrome/prompt.ts"], rules: { "eslint/no-restricted-properties": "off" } },
    ...APP_TEXT_OVERRIDES,
    ...APP_BOUNDARY_OVERRIDES,
    {
      files: ["apps/mobile/plugins/**/*.js", "apps/mobile/fingerprint.config.js"],
      env: { commonjs: true, node: true },
    },
    {
      files: [
        "apps/desktop/**/*.{ts,mjs}",
        "**/*.config.{js,mjs,cjs,ts,mts}",
        "eslint-plugin-studium/**/*.mjs",
        "scripts/**",
        "apps/connector/scripts/**",
        "apps/connector/evals/**",
        "**/tools/**",
      ],
      env: { node: true },
    },
    {
      files: [
        "apps/desktop/scripts/smoke.mjs",
        "apps/desktop/scripts/smokePdf.mjs",
        "apps/desktop/scripts/smokeRelay.mjs",
        "apps/desktop/scripts/smokeUnsent.mjs",
        "apps/desktop/scripts/install-check.mjs",
        "apps/desktop/store/shoot.mjs",
      ],
      env: { node: true, browser: true },
    },
    {
      files: ["packages/*/src/**/*.ts"],
      rules: {
        "sa/no-date": "error",
        "sa/no-locale": "error",
        "eslint/no-restricted-globals": ["error", ...PACKAGE_GLOBALS],
        "eslint/no-restricted-imports": [
          "error",
          {
            paths: NODE_BUILTINS.map((name) => ({ name, message: "Packages run on Hermes: no Node APIs." })),
            patterns: [
              { regex: "^node:", message: "Packages run on Hermes: no Node APIs." },
              { regex: "^(react-native(/|$)|expo($|-)|@expo/)", message: "Only the app touches native modules." },
            ],
          },
        ],
      },
    },
    { files: ["packages/core/src/time/**/*.ts"], rules: { "sa/no-date": "off" } },
    {
      files: ["packages/connector/src/**/*.ts"],
      rules: { "eslint/no-restricted-globals": ["error", ...CONNECTOR_GLOBALS] },
    },
    {
      files: ["packages/connector/src/**/testing.ts"],
      rules: { "eslint/no-restricted-globals": ["error", ...PACKAGE_GLOBALS] },
    },
    {
      files: ["packages/relay/src/**/*.ts"],
      rules: {
        "eslint/no-restricted-globals": [
          "error",
          ...PACKAGE_GLOBALS,
          ...RELAY_PLATFORM.map((name) => ({ name, message: relayPlatformMessage(name) })),
        ],
        "eslint/no-restricted-properties": [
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
      files: ["packages/relay/src/**/testing/**"],
      rules: {
        "eslint/no-restricted-globals": ["error", ...PACKAGE_GLOBALS],
        "eslint/no-restricted-properties": "off",
      },
    },
    {
      files: ["**/*.test.ts", "**/*.test.tsx", "**/*.bench.ts"],
      rules: {
        "sa/no-date": "off",
        "sa/no-locale": "off",
        "eslint/no-restricted-globals": "off",
        "eslint/no-restricted-imports": "off",
        "eslint/no-restricted-properties": "off",
      },
    },
    {
      files: ["apps/desktop/src/**/*.ts"],
      rules: {
        "eslint/no-restricted-imports": [
          "error",
          {
            patterns: [{ regex: "mobile/src", message: "Import from @studium-autopilot/bridge, not apps/mobile/src." }],
          },
        ],
      },
    },
  ],
};
