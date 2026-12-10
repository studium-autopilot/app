import { describe, expect, it } from "vitest";
import { documentFileName, downloadExtension, folderName, nameKey, uniqueName } from "./names";

describe("document and folder names", () => {
  it("sanitizes unsafe characters, strips join passwords and prefixes the module code once", () => {
    expect(documentFileName(null, "Übung 1: Lösung/Teil A", "pdf", "x")).toBe("Übung 1 - Lösung-Teil A.pdf");
    expect(documentFileName(null, "...versteckt", "pdf", "x")).toBe("versteckt.pdf");
    expect(documentFileName("B110", "Folien Kapitel 3", "pdf", "1")).toBe("B110 Folien Kapitel 3.pdf");
    expect(documentFileName("B110", "B110 Folien Kapitel 3", "pdf", "1")).toBe("B110 Folien Kapitel 3.pdf");
    expect(folderName("Statistik (Passwort: Igel42)", "5")).toBe("Statistik");
    expect(documentFileName("B110", "Passwort: Igel42", "pdf", "7")).toBe("B110 ILIAS 7.pdf");
    const long = documentFileName(null, "Ä".repeat(300), "pdf", "x");
    expect(long.endsWith(".pdf") && long.length <= 120).toBe(true);
  });

  it("numbers collisions case- and normalization-insensitively and picks download extensions", () => {
    const taken = new Set(["Folien.pdf", "Folien (2).pdf"].map(nameKey));
    expect(uniqueName("FOLIEN.pdf", taken)).toBe("FOLIEN (3).pdf");
    expect(uniqueName("Übung", new Set([nameKey("U\u0308bung")]))).toBe("Übung (2)");
    expect(downloadExtension("Skript.PDF", "pptx", "application/octet-stream")).toBe("pdf");
    expect(downloadExtension(null, null, "application/pdf; charset=binary")).toBe("pdf");
  });
});
