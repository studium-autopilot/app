import { RuleTester } from "eslint";
import tseslint from "typescript-eslint";
import { describe, it } from "vitest";
import rule from "./icon-size.mjs";

const tester = new RuleTester({
  languageOptions: { parser: tseslint.parser, parserOptions: { ecmaFeatures: { jsx: true } } },
});

describe("studium/icon-size", () => {
  it("requires ICON role tokens on <Icon size={...}>", () => {
    tester.run("icon-size", rule, {
      valid: [
        '<Icon name="chevron.right" size={ICON.chevron} />',
        '<Icon name="safari" size={small ? ICON.symbol : ICON.row} />',
        '<Icon name="checkmark" />',
        '<Other size={14} />',
      ],
      invalid: [
        { code: '<Icon name="chevron.right" size={13} />', errors: [{ message: /ICON\.\*/ }] },
        { code: '<Icon name="safari" size={small ? 14 : 16} />', errors: [{ message: /ICON\.\*/ }] },
      ],
    });
  });
});
