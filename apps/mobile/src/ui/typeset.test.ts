import { describe, expect, it } from "vitest";
import { syllables, typeset, typesetWords, unbreakable } from "./typeset";

const shown = (text: string) => typeset(text).replaceAll("\u00ad", "-").replaceAll("\u00a0", "_");

describe("typeset", () => {
  it("breaks long German words where German hyphenation allows, compounds at their seams", () => {
    expect(shown("Betriebswirtschaftslehre")).toBe("Be-triebs-wirt-schafts-leh-re");
    expect(shown("Orientierungsprüfung")).toBe("Ori-en-tie-rungs-prü-fung");
    expect(shown("Wirtschaftswissenschaft")).toBe("Wirt-schafts-wis-sen-schaft");
    expect(shown("Tutoriumsblatt")).toBe("Tu-to-ri-ums-blatt");
    expect(shown("Datenanalyse")).toBe("Da-ten-ana-ly-se");
    expect(shown("Jahresabschluss")).toBe("Jah-res-ab-schluss");
    expect(shown("Prüfungsanmeldung")).toBe("Prü-fungs-an-mel-dung");
  });

  it("gives the syllables of a shorter word to text that sets its own lines", () => {
    expect(syllables("Datenanalyse")).toEqual(["Da", "ten", "ana", "ly", "se"]);
    expect(syllables("Kupferbau")).toEqual(["Kup", "fer", "bau"]);
    expect(syllables("BWL")).toEqual(["BWL"]);
  });

  it("leaves short words, numbers and links alone", () => {
    expect(shown("Abgabe Übungsblatt 4 · Mathe")).toBe("Abgabe Übungsblatt 4 · Mathe");
    expect(shown("https://ilias.uni-tuebingen.de")).toBe("https://ilias.uni-tuebingen.de");
  });

  it("binds a module code to the word after it", () => {
    expect(shown("Klausur B180 Buchhaltung")).toBe("Klausur B180_Buchhaltung");
    expect(shown("SQ100 Kurs, E371A Seminar")).toBe("SQ100_Kurs, E371A_Seminar");
    expect(shown("Raum 037 · WS 2026/27 · HS 9")).toBe("Raum 037 · WS 2026/27 · HS 9");
  });

  it("changes nothing but the breaks", () => {
    const text = "Einführung in die Betriebswirtschaftslehre (B110)";
    expect(typeset(text).replaceAll("\u00ad", "").replaceAll("\u00a0", " ")).toBe(text);
  });
});

describe("typesetWords", () => {
  it("splits the set text at spaces, line breaks and tabs: a module code stays with its word, a long word keeps its soft hyphens", () => {
    expect(typesetWords("E210 Mikro II")).toEqual(["E210 Mikro", "II"]);
    expect(typesetWords(" Quellen und\n\tInteressen ")).toEqual(["Quellen", "und", "Interessen"]);
    expect(typesetWords("Datenanalyse")).toEqual(["Da­ten­ana­ly­se"]);
    expect(typesetWords("")).toEqual([]);
  });
});

describe("unbreakable", () => {
  it("names the pieces a line may not divide: words, long words cut at their soft hyphens, a module code with its word", () => {
    expect(unbreakable("Lösung Übungsblatt 01")).toEqual(["Lösung", "Übungsblatt", "01"]);
    expect(unbreakable("Wirtschaftswissenschaft")).toEqual(["Wirt-", "schafts-", "wis-", "sen-", "schaft"]);
    expect(unbreakable("S110 Datenanalyse")).toEqual(["S110\u00a0Da-", "ten-", "ana-", "ly-", "se"]);
    expect(unbreakable("")).toEqual([]);
  });
});

describe("typeset's cache", () => {
  it("sets a text the same from the cache as the first time, also once many other texts pushed it out", () => {
    const text = "B180 Jahresabschluss und Datenanalyse";
    const first = typeset(text);
    expect(typeset(text)).toBe(first);
    for (let i = 0; i < 1200; i += 1) typeset(`Tutoriumsblatt ${i}`);
    expect(typeset(text)).toBe(first);
    expect(shown("Tutoriumsblatt 7")).toBe(shown("Tutoriumsblatt 7"));
  });
});
