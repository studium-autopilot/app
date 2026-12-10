import { describe, expect, it } from "vitest";
import { RELAY_CONSENT_PARTS, RELAY_FAILURE_TEXT, relayConsentParts } from "../settings/relayText";
import { CODE_HINT, SET_UP_ON_PHONE_FIRST, joinAnswerText, welcomeOffersJoin, welcomeOffersObsidian } from "./joinText";

describe("the Windows app's join sheet", () => {
  it("shows the iPhone's consent worded for a device that joins: the key comes with the code", () => {
    const joining = relayConsentParts("joins");
    expect(RELAY_CONSENT_PARTS).toEqual(relayConsentParts("sets-up"));
    expect(joining.map((part) => part.label)).toEqual(RELAY_CONSENT_PARTS.map((part) => part.label));
    // Every part but one is the iPhone's word for word, so what goes, where, what never goes, every kind and how it ends stay one list.
    const differing = joining.filter((part, i) => part.text !== RELAY_CONSENT_PARTS[i]?.text).map((part) => part.label);
    expect(differing).toEqual(["Wer es lesen kann"]);
    const text = (label: string) => joining.find((part) => part.label === label)?.text ?? "";
    expect(text("Wer es lesen kann")).toContain("Der Schlüssel kommt mit dem Code von deinem anderen Gerät und verlässt deine Geräte nie unverschlüsselt.");
    expect(text("Wer es lesen kann")).toContain("Ein Gerät, das du entfernst, behält den Schlüssel");
    // A PC has no "Alle Geräte trennen und neu verbinden" (it can't set a space up): the consent says where that button is.
    expect(text("Wer es lesen kann")).toContain("„Alle Geräte trennen und neu verbinden“ auf deinem iPhone oder iPad.");
    expect(RELAY_CONSENT_PARTS.find((part) => part.label === "Wer es lesen kann")?.text).toContain("neu verbinden“. Wir sehen");
    expect(text("Beenden")).toContain("90 Tagen");
  });

  it("says where the code comes from until a PC sets the sync up itself, and answers each outcome of the join", () => {
    expect(SET_UP_ON_PHONE_FIRST).toBe("Richte den Abgleich zuerst auf deinem iPhone oder iPad ein und gib hier den Code ein.");
    expect(CODE_HINT).toContain("20 Zeichen");
    expect(joinAnswerText({ kind: "joined", by: "iPhone" })).toBe("Verbunden mit: iPhone");
    expect(joinAnswerText({ kind: "failed", reason: "no-join" })).toBe(RELAY_FAILURE_TEXT["no-join"]);
    // A build without the relay's deps says so, not "only Code eingeben".
    expect(joinAnswerText({ kind: "failed", reason: "unsupported" })).toContain("noch nicht");
  });
});

describe("the welcome's offer to join (F5)", () => {
  it("shows only in the Windows app and only where the build has the relay", () => {
    expect(welcomeOffersJoin(true, { supported: true })).toBe(true);
    // The 1.0.1 Store build: the Windows app without the relay offered the sheet, which could only answer "noch nicht".
    expect(welcomeOffersJoin(true, { supported: false })).toBe(false);
    expect(welcomeOffersJoin(false, { supported: true })).toBe(false);
  });
});

describe("the welcome's \"Von Obsidian umsteigen\"", () => {
  it("shows on the iPhone and iPad, never in the Windows app, where Obsidian's answer can't come back", () => {
    expect(welcomeOffersObsidian(false)).toBe(true);
    expect(welcomeOffersObsidian(true)).toBe(false);
  });
});
