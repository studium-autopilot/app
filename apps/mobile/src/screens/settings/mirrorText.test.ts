import { describe, expect, it } from "vitest";
import type { MirrorSnapshot } from "../../state/mirror";
import { mirrorStatus, MIRROR_CONSENT_PARTS, shownAddress } from "./mirrorText";

const TODAY = "2026-11-28";
const AT = Date.UTC(2026, 10, 28, 13, 5);
const base: MirrorSnapshot = {
  available: true, setUp: true, on: true, address: "https://dav.example.org/ablage/", user: "student", files: 157, total: 157,
  completeAt: AT, contactAt: AT, problem: null, pushing: false, paused: false,
};

describe("the mirror's words", () => {
  it("say how far the copy is and when it was last complete", () => {
    expect(mirrorStatus(base, TODAY)).toEqual({ text: "157 Unterlagen · vollständig 14:05", warn: false });
    expect(mirrorStatus({ ...base, files: 120 }, TODAY)).toEqual({ text: "120 von 157 Unterlagen", warn: false });
    expect(mirrorStatus({ ...base, files: 1, total: 1 }, TODAY).text).toBe("1 Unterlage · vollständig 14:05");
    expect(mirrorStatus({ ...base, files: 40, pushing: true }, TODAY).text).toBe("Kopiert … · 40 von 157 Unterlagen");
    expect(mirrorStatus({ ...base, total: 0, files: 0, completeAt: null }, TODAY).text).toBe("Noch keine Unterlagen");
  });

  it("let an unreachable server only wait, and warn where the student has to act", () => {
    expect(mirrorStatus({ ...base, files: 120, problem: "unreachable" }, TODAY)).toEqual({ text: "120 von 157 Unterlagen · Server nicht erreichbar, die App versucht es wieder", warn: false });
    for (const problem of ["login", "full", "server", "other-device", "app"] as const) expect(mirrorStatus({ ...base, problem }, TODAY).warn, problem).toBe(true);
    expect(mirrorStatus({ ...base, on: false }, TODAY).text).toBe("Aus, die Kopie auf dem Server bleibt");
    expect(mirrorStatus({ ...base, paused: true }, TODAY).text).toBe("Nicht im Demo-Modus");
  });

  it("show the address without https:// and the trailing slash", () => {
    expect(shownAddress("https://dav.example.org/ablage/")).toBe("dav.example.org/ablage");
  });

  it("consent to every part of the manifest and to what never goes, before the switch", () => {
    const text = MIRROR_CONSENT_PARTS.map((part) => part.text).join(" ");
    // The manifest's fields (packages/uni mirrorManifest.ts), each in words.
    for (const words of ["Ordner und Dateiname", "Modul", "Titel in ILIAS", "ILIAS-Link", "Änderungsdatum", "aus ILIAS entfernt", "Seiten in einer neuen Fassung", "mit deinen Notizen", "bis 50 MB", "ohne Videos"]) {
      expect(text, words).toContain(words);
    }
    for (const words of ["unverschlüsselt", "nicht über unseren Server", "Schlüsselbund", "Mails", "Uni-Login", "Cookies", "Datenbank", "Suchindex", "selbst in den Ordner gelegt", "Auf dem Server löschen"]) {
      expect(text, words).toContain(words);
    }
  });
});
