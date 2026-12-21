import { describe, it } from "vitest";
import { runStudiumRuleTest } from "./oxlintTester.mjs";

describe("studium/icon-size", () => {
  it("requires ICON role tokens on <Icon size={...}>", () => {
    runStudiumRuleTest("icon-size", {
      valid: [
        '<Icon name="chevron.right" size={ICON.chevron} />',
        '<Icon name="safari" size={small ? ICON.symbol : ICON.row} />',
        '<Icon name="checkmark" />',
        "<Other size={14} />",
      ],
      invalid: [
        { code: '<Icon name="chevron.right" size={13} />', errors: [{ message: /ICON\.\*/ }] },
        { code: '<Icon name="safari" size={small ? 14 : 16} />', errors: [{ message: /ICON\.\*/ }] },
      ],
    });
  });
});
