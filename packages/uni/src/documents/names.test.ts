import { describe, expect, it } from "vitest";
import { documentFileName, downloadExtension, folderName, nameKey, uniqueName } from "./names";

describe("document and folder names", () => {
  it("sanitizes unsafe characters, strips join passwords and prefixes the module code once", () => {
    expect(documentFileName(null, "Übung 1: Lösung/Teil A", "pdf", "x", {})).toBe("Übung 1 - Lösung-Teil A.pdf");
    expect(documentFileName(null, "...versteckt", "pdf", "x", {})).toBe("versteckt.pdf");
    expect(documentFileName("B110", "Folien Kapitel 3", "pdf", "1", {})).toBe("B110 Folien Kapitel 3.pdf");
    expect(documentFileName("B110", "B110 Folien Kapitel 3", "pdf", "1", {})).toBe("B110 Folien Kapitel 3.pdf");
    expect(folderName("Statistik (Passwort: Igel42)", "5")).toBe("Statistik");
    expect(documentFileName("B110", "Passwort: Igel42", "pdf", "7", {})).toBe("B110 ILIAS 7.pdf");
    const long = documentFileName(null, "Ä".repeat(300), "pdf", "x", {});
    expect(long.endsWith(".pdf") && long.length <= 120).toBe(true);
  });

  it("doesn't double a code the title starts with as a word: a generic code, or a code as its handbook prints it", () => {
    const plain = {};
    const mew = { codePrefix: "MEW-" };
    const chemie = { codePrefix: "CHE-" };
    expect(documentFileName("OC1", "OC1 Übungsblatt 1", "pdf", "1", plain)).toBe("OC1 Übungsblatt 1.pdf");
    expect(documentFileName("OC1", "OC1-Übung Lösungen", "pdf", "1", plain)).toBe("OC1-Übung Lösungen.pdf");
    expect(documentFileName("MEW-MA-01", "MA-01 Folien 1", "pdf", "1", mew)).toBe("MA-01 Folien 1.pdf");
    expect(documentFileName("MEW-MA-01", "MEW-MA-01 Folien 1", "pdf", "1", mew)).toBe("MEW-MA-01 Folien 1.pdf");
    expect(documentFileName("CHE-OC1", "OC1 Übungsblatt 2", "pdf", "1", chemie)).toBe("OC1 Übungsblatt 2.pdf");
    // A longer word that begins with the code is another word; a printed code too generic for titles isn't the module's.
    expect(documentFileName("OC1", "OC10 Übersicht", "pdf", "1", plain)).toBe("OC1 OC10 Übersicht.pdf");
    expect(documentFileName("OC1", "OC1a Lösungen", "pdf", "1", plain)).toBe("OC1 OC1a Lösungen.pdf");
    expect(documentFileName("MEW-MA-01", "MA-010 Folien", "pdf", "1", mew)).toBe("MEW-MA-01 MA-010 Folien.pdf");
    expect(documentFileName("MEW-MA-01", "MA-01 Folien", "pdf", "1", plain)).toBe("MEW-MA-01 MA-01 Folien.pdf");
    expect(documentFileName("CHE-P", "P Übung 3", "pdf", "1", chemie)).toBe("CHE-P P Übung 3.pdf");
    // WiWi's titles as before.
    expect(documentFileName("B180", "B180-1 Übung", "pdf", "1", plain)).toBe("B180-1 Übung.pdf");
    expect(documentFileName("B110", "B110Folien", "pdf", "1", plain)).toBe("B110 B110Folien.pdf");
    expect(documentFileName("QDS-EC1", "QDS-EC10 Folien", "pdf", "1", plain)).toBe("QDS-EC1 QDS-EC10 Folien.pdf");
    // Composed catalog: a part's codePrefix also suppresses doubling its printed code.
    const composed = {
      composition: {
        frame: "krpo2021",
        parts: [
          { id: "hf-geschichte-po2023", role: "major" as const, name: "Geschichte", department: "geschichte" },
          {
            id: "nf-politikwissenschaft-po2024",
            role: "minor" as const,
            name: "Politikwissenschaft",
            department: "politikwissenschaft",
            codePrefix: "POL-",
          },
        ],
        missing: [],
      },
    };
    expect(documentFileName("POL-M3", "M3 Folien", "pdf", "1", composed)).toBe("M3 Folien.pdf");
  });

  it("numbers collisions case- and normalization-insensitively and picks download extensions", () => {
    const taken = new Set(["Folien.pdf", "Folien (2).pdf"].map(nameKey));
    expect(uniqueName("FOLIEN.pdf", taken)).toBe("FOLIEN (3).pdf");
    expect(uniqueName("Übung", new Set([nameKey("U\u0308bung")]))).toBe("Übung (2)");
    expect(downloadExtension("Skript.PDF", "pptx", "application/octet-stream")).toBe("pdf");
    expect(downloadExtension(null, null, "application/pdf; charset=binary")).toBe("pdf");
  });
});
