import { describe, expect, it, vi } from "vitest";
import { consentDetailText, refreshProblemText } from "./labels";

vi.mock("../native/desktopPlatform", () => ({ insideDesktopApp: () => true }));

// docs/desktop.md › Login rules: the Windows app's main process lets the stored password go again only once it is entered again.
describe("labels in the Windows app", () => {
  it("tell the student after a consent page to enter the password again, also once a tap was refused", () => {
    const remedy = "Im Browser bei ILIAS bestätigen, dann Passwort neu eingeben";
    expect(consentDetailText()).toBe(remedy);
    expect(refreshProblemText("login-interactive", null, "consent")).toBe(`${remedy}.`);
    expect(refreshProblemText("login-paused", null, "consent")).toBe(`${remedy}.`);
  });

  it("leave every other login problem as on the phone", () => {
    expect(refreshProblemText("login-paused", null, null)).toBe("Uni-Login pausiert für 24 Stunden.");
    expect(refreshProblemText("login-interactive", null, "mfa")).toBe("Der zweite Faktor wird noch nicht unterstützt.");
    expect(refreshProblemText("login-rejected", null, "consent")).toBe("Uni-Login abgelehnt");
  });
});
