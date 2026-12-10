import { describe, expect, it } from "vitest";
import { consentDetailText, endsSoon, eventKindOf, itemTypeLabel, refreshProblemText } from "./labels";

describe("labels", () => {
  it("keeps amber for what ends within a week", () => {
    expect(endsSoon("2026-11-16", "2026-11-09")).toBe(true);
    expect(endsSoon("2026-11-09", "2026-11-09")).toBe(true);
    expect(endsSoon("2026-11-17", "2026-11-09")).toBe(false);
    expect(endsSoon("2027-02-21", "2026-11-09")).toBe(false);
  });

  it("names ILIAS objects as ILIAS does, anything else an Eintrag", () => {
    expect(itemTypeLabel("frm")).toBe("Forum");
    expect(itemTypeLabel("webr")).toBe("Link");
    expect(itemTypeLabel("mob")).toBe("Video");
    expect(itemTypeLabel("pg")).toBe("Inhaltsschnipsel");
    expect(itemTypeLabel("")).toBe("Eintrag");
    expect(itemTypeLabel("xyz")).toBe("Eintrag");
  });

  it("names in a closed university network's short form only the services that were closed", () => {
    expect(refreshProblemText("vpn-required", "ilias")).toBe("ILIAS nur mit eduVPN erreichbar.");
    expect(refreshProblemText("vpn-required", "alma")).toBe("Alma nur mit eduVPN erreichbar.");
    expect(refreshProblemText("vpn-required", "both")).toBe("ILIAS und Alma nur mit eduVPN erreichbar.");
    // A run logged without the services: both, the remedy is the same.
    expect(refreshProblemText("vpn-required", null)).toBe("ILIAS und Alma nur mit eduVPN erreichbar.");
    expect(refreshProblemText("offline", "ilias")).toBe("Keine Verbindung zum Internet.");
  });

  it("ask on the phone for a consent once in the browser: a tap after it logs in (the Windows app's words: labels.desktop.test.ts)", () => {
    expect(consentDetailText()).toBe("Einmal im Browser bei ILIAS bestätigen");
    expect(refreshProblemText("login-interactive", null, "consent")).toBe("Die Uni verlangt eine Bestätigung im Browser.");
    expect(refreshProblemText("login-paused", null, "consent")).toBe("Uni-Login pausiert für 24 Stunden.");
  });

  // Philip, 22.11.: "Klausuren und Semesterferien eindeutig". The Klausurphase drew as an exam, the Weihnachtspause as teaching.
  it("tells an exam period and a lecture-free entry from an exam and teaching", () => {
    const kind = (category: "exam" | "lectureFree" | "semester", patch: { end?: string; moduleCode?: string; interimTest?: boolean } = {}) =>
      eventKindOf({ category, interimTest: false, start: "2027-01-29", ...patch });
    expect(kind("exam", { end: "2027-02-13" })).toBe("examPeriod");
    expect(kind("exam")).toBe("exam");
    expect(kind("exam", { end: "2027-01-30", moduleCode: "B999" })).toBe("exam");
    expect(kind("exam", { interimTest: true })).toBe("uni");
    expect(kind("lectureFree", { end: "2027-02-13" })).toBe("lectureFree");
    expect(kind("lectureFree")).toBe("lectureFree");
    expect(kind("semester")).toBe("uni");
  });
});
