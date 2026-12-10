import { describe, expect, it } from "vitest";
import { fieldName, passwordAutoComplete } from "./webField";

describe("a text field on the web (the Windows app)", () => {
  it("is named by its label for a screen reader", () => {
    expect(fieldName("Benutzername")).toEqual({ accessibilityLabel: "Benutzername" });
    expect(fieldName(undefined)).toEqual({});
  });

  it("asks a password manager for the saved password of a login", () => {
    expect(passwordAutoComplete("web")).toBe("current-password");
  });
});

describe("a text field on iOS and Android", () => {
  it("is named by its label too, so VoiceOver and TalkBack say more than its value", () => {
    expect(fieldName("Passwort")).toEqual({ accessibilityLabel: "Passwort" });
  });

  it("takes the caller's own name over the label", () => {
    expect(fieldName("Code", "Code von deinem anderen Gerät")).toEqual({ accessibilityLabel: "Code von deinem anderen Gerät" });
  });

  it("keeps the autofill hint as it was", () => {
    expect(passwordAutoComplete("ios")).toBe("password");
  });
});
