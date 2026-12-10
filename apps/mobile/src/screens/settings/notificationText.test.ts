import { describe, expect, it } from "vitest";
import { deniedText, newDocumentsDetail } from "./notificationText";

describe("Mitteilungen switched off", () => {
  it("points to the iOS settings on iOS", () => {
    expect(deniedText("ios")).toBe("In den iOS-Einstellungen ausgeschaltet");
  });

  it("points to the Android settings on Android, where a refusal of the prompt lands too, and never names iOS", () => {
    expect(deniedText("android")).toBe("In den Android-Einstellungen ausgeschaltet");
    expect(deniedText("android")).not.toMatch(/iOS|iPhone|iPad/);
  });

  it("says in the Windows app that it has none yet, and never names iOS", () => {
    expect(deniedText("windows")).toBe("Gibt es in der Windows-App noch nicht");
    expect(deniedText("windows")).not.toMatch(/iOS|iPhone|iPad/);
  });
});

describe("Neue Unterlagen", () => {
  it("on iOS rings after a background refresh", () => {
    expect(newDocumentsDetail(false)).toBe("Nach einer Aktualisierung im Hintergrund");
  });

  it("in the Windows app, which never refreshes in the background, after any refresh", () => {
    expect(newDocumentsDetail(true)).toBe("Nach einer Aktualisierung");
  });
});
