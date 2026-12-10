import { describe, expect, it } from "vitest";
import { documentFileName, downloadExtension, folderName, isVariantOf, moduleFolderName, nameKey, uniqueName } from "./names";

describe("names on disk", () => {
  it("removes what iOS and the Files app can't take", () => {
    expect(documentFileName(null, "Übung 1: Lösung/Teil A", "pdf", "x")).toBe("Übung 1 - Lösung-Teil A.pdf");
    expect(documentFileName(null, "a\u0007b​c‮d", null, "x")).toBe("abcd");
    expect(documentFileName(null, "...versteckt", "pdf", "x")).toBe("versteckt.pdf");
    expect(documentFileName(null, "Zeile 1\nZeile 2\t!", null, "x")).toBe("Zeile 1 Zeile 2 !");
    expect(documentFileName(null, "Klausur 2025.PDF", "pdf", "x")).toBe("Klausur 2025.pdf");
    expect(documentFileName(null, "   ", "pdf", "7")).toBe("ILIAS 7.pdf");
  });

  it("keeps names within 120 characters and 240 bytes, extension included", () => {
    const long = documentFileName(null, "Ä".repeat(300), "pdf", "x");
    expect(long.endsWith(".pdf")).toBe(true);
    expect(long.length).toBeLessThanOrEqual(120);
    expect([...long].reduce((bytes, ch) => bytes + (ch.charCodeAt(0) < 0x80 ? 1 : 2), 0)).toBeLessThanOrEqual(240);
  });

  it("cuts a join password from every name", () => {
    expect(folderName("Statistik (Passwort: Igel42)", "5")).toBe("Statistik");
    expect(documentFileName("B110", "Passwort: Igel42", "pdf", "7")).toBe("B110 ILIAS 7.pdf");
    expect(folderName("Passwortsicherheit", "5")).toBe("Passwortsicherheit");
  });
});

describe("documentFileName", () => {
  it("prefixes the module code once", () => {
    expect(documentFileName("B110", "Folien Kapitel 3", "pdf", "1")).toBe("B110 Folien Kapitel 3.pdf");
    expect(documentFileName("B110", "B110 Folien Kapitel 3", "pdf", "1")).toBe("B110 Folien Kapitel 3.pdf");
    expect(documentFileName("B110", "B1100 Daten", "csv", "1")).toBe("B110 B1100 Daten.csv");
    expect(documentFileName(null, "Programm", "pdf", "1")).toBe("Programm.pdf");
  });

  it("names module folders from the catalog", () => {
    expect(moduleFolderName("S100", "Mathematische Methoden der Wirtschaftswissenschaft")).toBe("S100 Mathematische Methoden der Wirtschaftswissenschaft");
  });
});

describe("uniqueName", () => {
  it("numbers before the extension, case- and normalisation-insensitively", () => {
    const taken = new Set(["Folien.pdf", "Folien (2).pdf"].map(nameKey));
    expect(uniqueName("FOLIEN.pdf", taken)).toBe("FOLIEN (3).pdf");
    expect(uniqueName("Übung", new Set([nameKey("Übung")]))).toBe("Übung (2)");
    expect(uniqueName("frei.pdf", taken)).toBe("frei.pdf");
  });

  it("cuts the base so a numbered name still fits", () => {
    const name = `${"a".repeat(116)}.pdf`;
    const numbered = uniqueName(name, new Set([nameKey(name)]));
    expect([numbered.length, numbered.endsWith(" (2).pdf")]).toEqual([120, true]);
    expect(isVariantOf(numbered, name)).toBe(true);
    expect(isVariantOf("Folien (2).pdf", "Folien.pdf")).toBe(true);
    expect(isVariantOf("Fo (2).pdf", "Folien.pdf")).toBe(false);
  });
});

describe("downloadExtension", () => {
  it("prefers the announced file name, then the listing, then the content type", () => {
    expect(downloadExtension("Skript.PDF", "pptx", "application/octet-stream")).toBe("pdf");
    expect(downloadExtension(null, "zip", "application/pdf")).toBe("zip");
    expect(downloadExtension(null, null, "application/pdf; charset=binary")).toBe("pdf");
    expect(downloadExtension(null, null, "application/x-unknown")).toBeNull();
  });
});
