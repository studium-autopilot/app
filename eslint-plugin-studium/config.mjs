// Oxlint override blocks enforcing the mobile component library (`apps/mobile/src/ui/`):
// design tokens, primitive look ownership, curated public entrypoints, raw RN control bans, and bottom-up layer isolation.
// Ordered from broad to narrow so later overrides grant the documented exceptions (oxlint applies overrides in order).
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
const UI_PREFIXES = ["./ui", "../ui", "../**/ui"];
const PUBLIC_UI_ENTRYPOINTS = [
  "index",
  "tokens",
  "tokens/index",
  "text",
  "text/index",
  "charts",
  "charts/index",
  "charts/pure",
];
const UI_INTERNALS_IMPORT = {
  group: [
    ...UI_PREFIXES.map((prefix) => `${prefix}/**`),
    ...UI_PREFIXES.flatMap((prefix) => PUBLIC_UI_ENTRYPOINTS.map((entry) => `!${prefix}/${entry}`)),
  ],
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

export function createMobileUiConfig({ testing, merge }) {
  return [
    {
      // Design token enforcement across the mobile app.
      files: ["apps/mobile/{app,src}/**/*.{ts,tsx}"],
      rules: { "studium/radius-token": "error", "studium/no-raw-colors": "error" },
    },
    {
      files: ["apps/mobile/src/ui/tokens/radius.ts"],
      rules: { "studium/radius-token": "off" },
    },
    {
      files: [
        "apps/mobile/src/debug/**",
        "apps/mobile/src/ui/tokens/palette.ts",
        "apps/mobile/src/ui/tokens/obsidianPalette.ts",
        "apps/mobile/src/ui/tokens/riverPalette.ts",
        "apps/mobile/src/ui/tokens/roadPalette.ts",
        "apps/mobile/src/ui/tokens/colour.ts",
      ],
      rules: { "studium/no-raw-colors": "off" },
    },
    {
      // Icon size tokens and primitive look ownership (modeled on T3 Code's shadcn/no-restyle).
      files: ["apps/mobile/{app,src}/**/*.tsx"],
      rules: { "studium/icon-size": "error", "studium/no-ui-restyle": "error" },
    },
    {
      // GuideShot draws miniature browser/menu mockups at 9–12 pt scale.
      files: ["apps/mobile/src/screens/settings/GuideShot.tsx"],
      rules: { "studium/icon-size": "off" },
    },
    {
      files: ["apps/mobile/src/ui/**/*.tsx"],
      rules: { "studium/no-ui-restyle": "off" },
    },
    {
      // Public API boundary & raw primitive guard outside src/ui/.
      files: ["apps/mobile/{app,src,widgets}/**/*.{ts,tsx}"],
      rules: {
        "eslint/no-restricted-imports": [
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
        "eslint/no-restricted-imports": [
          "error",
          { paths: [RAW_RN_PRIMITIVES], patterns: [testing, merge, UI_INTERNALS_IMPORT] },
        ],
      },
    },
    {
      files: ["apps/mobile/src/services/sync/**/*.{ts,tsx}"],
      rules: {
        "eslint/no-restricted-imports": [
          "error",
          { paths: [RAW_RN_PRIMITIVES, RAW_RN_TEXT], patterns: [testing, UI_INTERNALS_IMPORT] },
        ],
      },
    },
    {
      // Component library isolation: src/ui/ never imports from app layers, state, services, native, screens, or demo.
      files: ["apps/mobile/src/ui/**/*.{ts,tsx}"],
      rules: {
        "eslint/no-restricted-imports": [
          "error",
          { paths: [ACTION_SHEET_IMPORT, UI_DEMO_IMPORT], patterns: [testing, merge, UI_OUTWARD_IMPORTS] },
        ],
      },
    },
    {
      // `actionSheet.ts` is the sole wrapper permitted to import ActionSheetIOS, while still obeying every other isolation rule.
      files: ["apps/mobile/src/ui/chrome/actionSheet.ts"],
      rules: {
        "eslint/no-restricted-imports": [
          "error",
          { paths: [UI_DEMO_IMPORT], patterns: [testing, merge, UI_OUTWARD_IMPORTS] },
        ],
      },
    },
    {
      // Pure token layer cannot import higher UI layers (keeps ui/tokens safe for Node tests and widgets).
      files: ["apps/mobile/src/ui/tokens/**/*.{ts,tsx}"],
      rules: {
        "eslint/no-restricted-imports": [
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
      rules: {
        "eslint/no-restricted-imports": [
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
    {
      files: ["apps/mobile/src/**/testing/**"],
      rules: { "eslint/no-restricted-imports": "off" },
    },
    {
      files: ["**/*.test.ts", "**/*.test.tsx"],
      rules: {
        "studium/radius-token": "off",
        "studium/no-raw-colors": "off",
        "studium/icon-size": "off",
        "studium/no-ui-restyle": "off",
      },
    },
  ];
}
