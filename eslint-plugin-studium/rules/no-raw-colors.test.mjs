import { describe, it } from "vitest";
import { runStudiumRuleTest } from "./oxlintTester.mjs";

describe("studium/no-raw-colors", () => {
  it("rejects hard-coded hex and rgb/hsl strings while allowing theme tokens and URL fragments", () => {
    runStudiumRuleTest("no-raw-colors", {
      valid: [
        "const c = colors.accentText;",
        'const url = "https://app.eduvpn.org/#windows";',
        'const id = "section#12";',
        "const shadow = `0 2px 10px ${withAlpha(colors.text, 0.2)}`;",
      ],
      invalid: [
        { code: 'const c = "#2c3440";', errors: [{ message: /bypasses the theme/ }] },
        { code: 'const c = "#fff";', errors: [{ message: /bypasses the theme/ }] },
        { code: 'const c = "#00000000";', errors: [{ message: /bypasses the theme/ }] },
        { code: 'const c = "rgba(0, 0, 0, 0.5)";', errors: [{ message: /bypasses the theme/ }] },
        { code: "const s = `0 2px 10px #000000`;", errors: [{ message: /bypasses the theme/ }] },
      ],
    });
  });
});
