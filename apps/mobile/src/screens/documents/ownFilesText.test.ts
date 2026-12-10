import { bundledCatalog } from "@studium-autopilot/core";
import { describe, expect, it } from "vitest";
import { addedText, ownFileGroups, ownFileName, ownFileType, ownFilesModule } from "./ownFilesText";

describe("own files", () => {
  it("read like ILIAS's rows: the name without its type, the type in the meta line", () => {
    expect(ownFileName("Altklausur WS25.pdf")).toEqual({ title: "Altklausur WS25", extension: "pdf" });
    expect(ownFileName("Notizen")).toEqual({ title: "Notizen", extension: "" });
    expect(ownFileType("Lab1 eigene Lösung.Rmd")).toBe("RMD");
    expect(ownFileType("Notizen")).toBe("");
  });

  it("stand by their folders on their page: the module folder's own first, then each folder under its path, none left out", () => {
    const files = [
      { name: "Klausur 2024.pdf", folder: "Altklausuren/2024", folderTitles: ["Altklausuren", "2024"] },
      { name: "Lab1.Rmd", folder: "R Lab 1", folderTitles: ["R Lab 1"] },
      { name: "Formelsammlung.pdf", folder: "", folderTitles: [] },
      { name: "Klausur 2024 Lösung.pdf", folder: "Altklausuren/2024", folderTitles: ["Altklausuren", "2024"] },
    ];
    expect(ownFileGroups(files).map((group) => [group.label, group.files.map((file) => file.name)])).toEqual([
      [null, ["Formelsammlung.pdf"]],
      ["Altklausuren › 2024", ["Klausur 2024.pdf", "Klausur 2024 Lösung.pdf"]],
      ["R Lab 1", ["Lab1.Rmd"]],
    ]);
    expect(ownFileGroups([])).toEqual([]);
  });

  // Final review: "CODES-SKRIPTE-DATEN-AUFZEICHNUNGEN AUS DEM DATA SCIENCE LAB › R LAB 1", the folder's name on disk, where the
  // module page and the folder pages say "Codes/Skripte/Daten/Aufzeichnungen aus dem Data Science Lab".
  it("name a folder as the module page does: ILIAS's title, not the name on disk", () => {
    const lab = { name: "Lab1.Rmd", folder: "Codes-Skripte-Daten/R Lab 1", folderTitles: ["Codes/Skripte/Daten", "R Lab 1"] };
    expect(ownFileGroups([lab]).map((group) => group.label)).toEqual(["Codes/Skripte/Daten › R Lab 1"]);
  });

  it("say the name a file got when it isn't the one picked, and what failed", () => {
    expect(addedText({ kind: "done", added: [{ name: "Altklausur WS25.pdf", renamed: false }], failed: 0 })).toBe("„Altklausur WS25“ hinzugefügt.");
    expect(addedText({ kind: "done", added: [{ name: "B110 Folien (2).pdf", renamed: true }], failed: 0 })).toBe("Hinzugefügt als „B110 Folien (2)“.");
    const two = [{ name: "Scan.pdf", renamed: false }, { name: "Scan (2).pdf", renamed: true }];
    expect(addedText({ kind: "done", added: two, failed: 0 })).toBe("2 Dateien hinzugefügt, 1 mit neuem Namen.");
    expect(addedText({ kind: "done", added: two, failed: 1 })).toBe("2 Dateien hinzugefügt, 1 mit neuem Namen. Eine ließ sich nicht hinzufügen.");
    expect(addedText({ kind: "done", added: [], failed: 1 })).toBe("Die Datei ließ sich nicht hinzufügen.");
    expect(addedText({ kind: "busy" })).toBe("Die Unterlagen ziehen gerade um. Versuch es gleich noch einmal.");
  });
});

describe("the own files' page", () => {
  it("names a module the catalog has as its other pages do", () => {
    expect(ownFilesModule(bundledCatalog(), "S110")).toEqual({ kind: "module", code: "S110", label: "S110 Datenanalyse" });
  });

  // Verifier, 01.12.: /unterlagen/eigene/XX999 offered "Datei hinzufügen", which made a folder for a module that doesn't exist.
  it("knows no module for a code the catalog doesn't have, so the page offers nothing to add", () => {
    expect(ownFilesModule(bundledCatalog(), "XX999")).toEqual({ kind: "unknown" });
    expect(ownFilesModule(bundledCatalog(), undefined)).toEqual({ kind: "unknown" });
    expect(ownFilesModule(bundledCatalog(), "")).toEqual({ kind: "unknown" });
  });
});
