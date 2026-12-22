// How the app writes text (rules in scripts/oxlint-guardrails.mjs): counted nouns through count/plural, lines with " · "
// through joinParts/partRuns, and no Date parsing a string. ui/text owns those helpers; the debug gallery shows raw samples.
export const APP_TEXT_OVERRIDES = [
  {
    files: ["apps/mobile/{app,src}/**/*.{ts,tsx}"],
    rules: {
      "sa/no-hand-plural": "error",
      "sa/no-hand-joined-parts": "error",
      "sa/no-date-string": "error",
      "sa/vocabulary": "error",
    },
  },
  {
    files: ["apps/mobile/src/ui/text/**", "apps/mobile/src/debug/**"],
    rules: { "sa/no-hand-plural": "off", "sa/no-hand-joined-parts": "off", "sa/vocabulary": "off" },
  },
];
