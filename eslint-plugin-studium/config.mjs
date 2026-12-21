/**
 * Flat-config rule blocks enforcing the mobile component library (`apps/mobile/src/ui/`, docs/components.md):
 * design tokens, primitive look ownership, curated public entrypoints, raw RN control bans, and bottom-up layer isolation.
 */
const ACTION_SHEET_IMPORT = {
  name: "react-native",
  importNames: ["ActionSheetIOS"],
  message: "ActionSheetIOS throws on Android: use showActionSheet from apps/mobile/src/ui.",
};
const RAW_RN_PRIMITIVES = {
  name: "react-native",
  importNames: ["ActionSheetIOS", "RefreshControl", "Switch", "TextInput", "TouchableHighlight", "TouchableOpacity"],
  message:
    "Use the component library primitives from src/ui (TextField, SwitchRow/SettingRow, Pressable/Button, Screen onRefresh, showActionSheet) instead of raw React Native controls.",
};
const RAW_RN_TEXT = {
  name: "react-native",
  importNames: ["Text"],
  message: "Use Txt from src/ui so typography, Dynamic Type, theme tones, and German hyphenation stay consistent.",
};
const UI_INTERNALS_IMPORT = {
  regex: "^\\.\\.?/(?:.*/)?ui/(?!((index|tokens|text|charts)(/index)?|charts/pure)$).+",
  message:
    "Import from the public component library entrypoints (ui, ui/tokens, ui/text, ui/charts, or ui/charts/pure) instead of internal ui/ sub-files.",
};
const UI_OUTWARD_IMPORTS = {
  regex: "(^|/)\\.\\./(?:\\.\\./)?(state|data|services|native|screens|debug|runtime|platform)(/|$)",
  message:
    "The component library (src/ui/) must stay independent of app state, services, native bridges, screens, routing, and platform I/O.",
};
const UI_DEMO_IMPORT = {
  name: "@studium-autopilot/demo",
  message: "The component library (src/ui/) must not depend on demo fixtures.",
};

export function createMobileUiConfig(plugin, { testing, merge }) {
  return [
    {
      // Design token enforcement across the mobile app (docs/design.md, docs/components.md).
      files: ["apps/mobile/{app,src}/**/*.{ts,tsx}"],
      ignores: ["**/*.test.ts", "**/*.test.tsx", "apps/mobile/src/ui/tokens/radius.ts"],
      plugins: { studium: plugin },
      rules: { "studium/radius-token": "error" },
    },
    {
      files: ["apps/mobile/{app,src}/**/*.{ts,tsx}"],
      ignores: [
        "**/*.test.ts",
        "**/*.test.tsx",
        "apps/mobile/src/debug/**",
        "apps/mobile/src/ui/tokens/palette.ts",
        "apps/mobile/src/ui/tokens/obsidianPalette.ts",
        "apps/mobile/src/ui/tokens/colour.ts",
      ],
      plugins: { studium: plugin },
      rules: { "studium/no-raw-colors": "error" },
    },
    {
      files: ["apps/mobile/{app,src}/**/*.tsx"],
      // GuideShot draws miniature browser/menu mockups at 9–12 pt scale.
      ignores: ["**/*.test.tsx", "apps/mobile/src/screens/settings/GuideShot.tsx"],
      plugins: { studium: plugin },
      rules: { "studium/icon-size": "error" },
    },
    {
      // Component library look ownership (modeled on T3 Code's shadcn/no-restyle): screens compose UI primitives via props/variants, never restyling them.
      files: ["apps/mobile/{app,src}/**/*.tsx"],
      ignores: ["**/*.test.tsx", "apps/mobile/src/ui/**"],
      plugins: { studium: plugin },
      rules: { "studium/no-ui-restyle": "error" },
    },
    {
      // Public API boundary & raw primitive guard outside src/ui/ (except sync, tests, and the three inline rich-text span renderers).
      files: ["apps/mobile/{app,src,widgets}/**/*.{ts,tsx}"],
      ignores: [
        "**/*.test.ts",
        "**/*.test.tsx",
        "apps/mobile/src/**/testing/**",
        "apps/mobile/src/ui/**",
        "apps/mobile/src/services/sync/**",
        "apps/mobile/src/screens/documents/PageLinkText.tsx",
        "apps/mobile/src/screens/documents/SearchResults.tsx",
        "apps/mobile/src/screens/mail/MailBody.tsx",
        "apps/mobile/src/debug/**",
      ],
      rules: {
        "no-restricted-imports": [
          "error",
          { paths: [RAW_RN_PRIMITIVES, RAW_RN_TEXT], patterns: [testing, merge, UI_INTERNALS_IMPORT] },
        ],
      },
    },
    {
      // Inline nested <Text> span renderers and debug-only harnesses still obey every other UI boundary rule.
      files: [
        "apps/mobile/src/screens/documents/PageLinkText.tsx",
        "apps/mobile/src/screens/documents/SearchResults.tsx",
        "apps/mobile/src/screens/mail/MailBody.tsx",
        "apps/mobile/src/debug/**/*.{ts,tsx}",
      ],
      rules: {
        "no-restricted-imports": [
          "error",
          { paths: [RAW_RN_PRIMITIVES], patterns: [testing, merge, UI_INTERNALS_IMPORT] },
        ],
      },
    },
    {
      files: ["apps/mobile/src/services/sync/**/*.{ts,tsx}"],
      ignores: ["**/*.test.ts", "apps/mobile/src/**/testing/**"],
      rules: {
        "no-restricted-imports": [
          "error",
          { paths: [RAW_RN_PRIMITIVES, RAW_RN_TEXT], patterns: [testing, UI_INTERNALS_IMPORT] },
        ],
      },
    },
    {
      // Component library isolation: src/ui/ never imports from app layers, state, services, native, screens, or demo.
      files: ["apps/mobile/src/ui/**/*.{ts,tsx}"],
      ignores: [
        "**/*.test.ts",
        "**/*.test.tsx",
        "apps/mobile/src/ui/testing/**",
        "apps/mobile/src/ui/chrome/actionSheet.ts",
      ],
      rules: {
        "no-restricted-imports": [
          "error",
          { paths: [ACTION_SHEET_IMPORT, UI_DEMO_IMPORT], patterns: [testing, merge, UI_OUTWARD_IMPORTS] },
        ],
      },
    },
    {
      // `actionSheet.ts` is the sole wrapper permitted to import ActionSheetIOS, while still obeying every other isolation rule.
      files: ["apps/mobile/src/ui/chrome/actionSheet.ts"],
      rules: {
        "no-restricted-imports": ["error", { paths: [UI_DEMO_IMPORT], patterns: [testing, merge, UI_OUTWARD_IMPORTS] }],
      },
    },
    {
      // Pure token layer cannot import higher UI layers (keeps ui/tokens safe for Node tests and widgets).
      files: ["apps/mobile/src/ui/tokens/**/*.{ts,tsx}"],
      ignores: ["**/*.test.ts", "**/*.test.tsx"],
      rules: {
        "no-restricted-imports": [
          "error",
          {
            paths: [ACTION_SHEET_IMPORT, UI_DEMO_IMPORT],
            patterns: [
              testing,
              merge,
              UI_OUTWARD_IMPORTS,
              {
                regex: "^\\.\\./(text|primitives|rows|chrome|charts)(/|$)",
                message: "ui/tokens/ is the base layer and cannot import higher UI layers.",
              },
            ],
          },
        ],
      },
    },
    {
      // Pure text layer can depend only on tokens, never on React Native components in primitives/rows/chrome/charts.
      files: ["apps/mobile/src/ui/text/**/*.{ts,tsx}"],
      ignores: ["**/*.test.ts", "**/*.test.tsx"],
      rules: {
        "no-restricted-imports": [
          "error",
          {
            paths: [ACTION_SHEET_IMPORT, UI_DEMO_IMPORT],
            patterns: [
              testing,
              merge,
              UI_OUTWARD_IMPORTS,
              {
                regex: "^\\.\\./(primitives|rows|chrome|charts)(/|$)",
                message: "ui/text/ may depend only on ui/tokens/, never on UI components.",
              },
            ],
          },
        ],
      },
    },
  ];
}
