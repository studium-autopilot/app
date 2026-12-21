import iconSize from "./rules/icon-size.mjs";
import noRawColors from "./rules/no-raw-colors.mjs";
import noUiRestyle from "./rules/no-ui-restyle.mjs";
import radiusToken from "./rules/radius-token.mjs";

/**
 * Local ESLint plugin enforcing the component library's rules in code (AGENTS.md › Rules and what enforces them):
 * tokenised radii and icon sizes, theme-only colours, and UI primitive look ownership.
 */
export default {
  meta: { name: "eslint-plugin-studium" },
  rules: {
    "radius-token": radiusToken,
    "icon-size": iconSize,
    "no-raw-colors": noRawColors,
    "no-ui-restyle": noUiRestyle,
  },
};
