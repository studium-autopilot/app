import { RuleTester } from "eslint";
import tseslint from "typescript-eslint";
import { describe, it } from "vitest";
import rule from "./radius-token.mjs";

const tester = new RuleTester({
  languageOptions: { parser: tseslint.parser, parserOptions: { ecmaFeatures: { jsx: true } } },
});

describe("studium/radius-token", () => {
  it("accepts radius tokens and zero, and rejects raw numbers or division", () => {
    tester.run("radius-token", rule, {
      valid: [
        "const s = { borderRadius: RADIUS.card };",
        "const s = { borderRadius: SYSTEM_RADIUS.popover };",
        "const s = { borderRadius: concentric(RADIUS.card, SPACE.m) };",
        "const s = { borderRadius: enclosing(RADIUS.mark, 2) };",
        "const s = { borderTopLeftRadius: 0, borderBottomLeftRadius: 0 };",
        "const s = { borderRadius: open ? RADIUS.card : 0 };",
        "const s = { borderRadius: diameter / 2 };",
      ],
      invalid: [
        { code: "const s = { borderRadius: 8 };", errors: [{ message: /RADIUS/ }] },
        { code: "const s = { borderRadius: 1.5 };", errors: [{ message: /RADIUS/ }] },
        { code: "const s = { borderTopRightRadius: 12 };", errors: [{ message: /RADIUS/ }] },
        { code: "const s = { borderRadius: -8 };", errors: [{ message: /borderRadius: -8/ }] },
        { code: "const s = { borderRadius: open ? 8 : 0 };", errors: [{ message: /RADIUS/ }] },
      ],
    });
  });
});
