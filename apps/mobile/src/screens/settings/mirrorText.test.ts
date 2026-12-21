import { describe, expect, it } from "vitest";
import { MIRROR_CONSENT_PARTS } from "./mirrorText";

describe("mirror consent completeness (rule 10)", () => {
  it("names every manifest field and everything that never leaves the device", () => {
    const text = MIRROR_CONSENT_PARTS.map((part) => part.text).join(" ");
    for (const words of [
      "Ordner und Dateiname",
      "Modul",
      "Titel in ILIAS",
      "ILIAS-Link",
      "Änderungsdatum",
      "aus ILIAS entfernt",
      "Seiten in einer neuen Fassung",
      "mit deinen Notizen",
      "bis 50 MB",
      "ohne Videos",
    ]) {
      expect(text, words).toContain(words);
    }
    for (const words of [
      "unverschlüsselt",
      "nicht über unseren Server",
      "Schlüsselbund",
      "Mails",
      "Uni-Login",
      "Cookies",
      "Datenbank",
      "Suchindex",
      "selbst in den Ordner gelegt",
      "Auf dem Server löschen",
    ]) {
      expect(text, words).toContain(words);
    }
  });
});
