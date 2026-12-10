import { describe, expect, it } from "vitest";
import { importCounts, moreWarnings, obsidianCounts, obsidianFiles, skippedEntries } from "./importText";

describe("the import sheets' words", () => {
  it("counts what a plain-text import does", () => {
    expect(importCounts({ added: 3, updated: 1, unchanged: 0 })).toBe("3 neu · 1 aktualisiert · 0 unverändert");
    expect(moreWarnings(4)).toBe("und 4 weitere Hinweise");
    expect(obsidianFiles(2, 1)).toBe("2 Stapel-Dateien · 1 Lernstand-Datei");
    expect(obsidianCounts({ decks: 2, newDecks: 1, added: 40, updated: 3 })).toBe("2 Stapel (1 neu) · 40 Karten neu · 3 aktualisiert");
    expect(skippedEntries(2)).toBe("2 Einträge im Lernstand gehören zu keiner Karte und bleiben weg.");
  });

  it("says one in the singular (hand-built plurals said \"1 weitere Hinweise\", \"1 Karten neu\", \"1 Einträge … gehören\")", () => {
    expect(moreWarnings(1)).toBe("und 1 weiterer Hinweis");
    expect(obsidianCounts({ decks: 1, newDecks: 0, added: 1, updated: 0 })).toBe("1 Stapel (0 neu) · 1 Karte neu · 0 aktualisiert");
    expect(skippedEntries(1)).toBe("1 Eintrag im Lernstand gehört zu keiner Karte und bleibt weg.");
  });
});
