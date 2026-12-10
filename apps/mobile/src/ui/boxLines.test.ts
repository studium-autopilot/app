import { describe, expect, it } from "vitest";
import { boxLines, linesFit, nameForms, nameHead, roomForm, roomLines, ROOM_STYLES } from "./boxLines";

/** Inside a box of the iPhone week (iPhone 18 Pro, a day column of 68 pt): about 55 pt. */
const PHONE = 55;
const NBSP = String.fromCharCode(0xa0);

describe("boxLines", () => {
  it("breaks a long name at its German syllables, as Obsidian's week does", () => {
    expect(boxLines("Datenanalyse", PHONE, "semibold")).toEqual(["Daten-", "analyse"]);
    // An iPhone 18 Pro's box, shrunk as a line may (88 %): at the compound's joint, where both halves fit.
    expect(boxLines("Jahresabschluss", PHONE / 0.88, "semibold")).toEqual(["Jahres-", "abschluss"]);
    expect(boxLines("Rechnungswesen", 72, "semibold")).toEqual(["Rechnungs-", "wesen"]);
  });

  it("never leaves a piece of under four letters on a line (review 17.11.: \"Jahres- / ab- / schluss\", \"Unter- / neh- / menssi-\")", () => {
    const pieces = (lines: readonly string[]) => lines.filter((line) => line.endsWith("-") || !line.includes(" ")).map((line) => line.replace(/-$/, ""));
    // An iPhone SE's box (54 pt, 1 pt beside the text): "Jahres-", "abschluss"; "Quant.", "Methoden", not "Metho-", "den".
    expect(boxLines("Jahresabschluss", 54 / 0.88, "semibold")).toEqual(["Jahres-", "abschluss"]);
    expect(boxLines("Quant. Methoden", 54 / 0.88, "semibold")).toEqual(["Quant.", "Methoden"]);
    for (const name of ["Unternehmenssimulation General Management", "Konzernrechnungslegung", "Wirtschaftsgeschichte der Welt"]) {
      for (const width of [PHONE, PHONE / 0.88, 48 / 0.88]) {
        const lines = boxLines(name, width, "semibold");
        if (linesFit(lines, width, "semibold")) expect(pieces(lines).every((piece) => piece.length >= 4), `${name} at ${width}`).toBe(true);
      }
    }
    // Where no pieces of four letters fit the line, the ones that run over least: the caller sees it (`linesFit`) and takes
    // another form; with shorter pieces allowed, the line breaks as before.
    expect(linesFit(boxLines("Jahresabschluss", PHONE, "semibold"), PHONE, "semibold")).toBe(false);
    expect(boxLines("Jahresabschluss", PHONE, "semibold", true, 1)).toEqual(["Jahres-", "ab-", "schluss"]);
  });

  it("breaks a word at its own hyphen without a second one (\"Continuous-time\")", () => {
    expect(boxLines("Continuous-time Derivatives", 80, "semibold")).toEqual(["Continuous-", "time", "Derivatives"]);
  });

  it("keeps short words whole and fills a line with them, a narrow letter counting less than a wide one", () => {
    expect(boxLines("Kupferbau HS 25", 60, "regular")).toEqual(["Kupferbau", `HS${NBSP}25`]);
    expect(boxLines("HS 0.02", PHONE, "regular")).toEqual([`HS${NBSP}0.02`]);
    // Eight letters, but an i and two I: one line ("Mikro II" took two by the average letter).
    expect(boxLines("Mikro II", 45, "semibold")).toEqual(["Mikro II"]);
    expect(boxLines("Mathebuch", 45, "semibold")).toEqual(["Mathe-", "buch"]);
  });
});

describe("a room's forms, one per grid (review 17.11.: \"Kupferbau, Hörsaal 21\" beside \"Kupferbau, HS 22\" and \"Hörsaal 9\")", () => {
  const forms = (room: string) => ROOM_STYLES.map((style) => roomForm(room, style));

  it("writes a lecture hall with its building, with HS, then without its building", () => {
    expect(forms("Kupferbau, Hörsaal 21")).toEqual(["Kupferbau, Hörsaal 21", "Kupferbau, Hörsaal 21", "Kupferbau, HS 21", "HS 21"]);
    expect(forms("Neue Aula, Audimax")).toEqual(["Neue Aula, Audimax", "Neue Aula, Audimax", "Neue Aula, Audimax", "Audimax"]);
  });

  it("keeps a room's word where its building is an address (\"Mohlstraße 36 E02\" read as one address, review 17.11.)", () => {
    expect(forms("Mohlstraße 36, Raum E02").at(-1)).toBe("Mohlstraße 36, Raum E02");
    expect(roomLines("Mohlstraße 36, Raum E02", 127, "regular", 2, "number")).toEqual(["Mohlstraße 36,", `Raum${NBSP}E02`]);
    expect(roomLines("Mohlstraße 36, Raum E02", PHONE, "regular", 2, "number")).toEqual([`Raum${NBSP}E02`]);
  });

  it("keeps the building where the number alone names no place (\"Raum 037\")", () => {
    expect(forms("Brechtbau, Raum 037")).toEqual(["Brechtbau, Raum 037", "Brechtbau, Raum 037", "Brechtbau, Raum 037", "Brechtbau 037"]);
    // No building known: the room as written, without its brackets.
    expect(forms("Seminarraum E 02 (WiWi Sem Mohl)")).toEqual(["Seminarraum E 02 (WiWi Sem Mohl)", "Seminarraum E 02", "Seminarraum E 02", "Seminarraum E 02"]);
  });

  it("names a room without a number with its building, a room numbered in its building with the word that says what it is", () => {
    // "Foyer" alone names no place; "Audimax" and "Festsaal" do.
    expect(forms("Universitätsbibliothek, Foyer").at(-1)).toBe("Universitätsbibliothek, Foyer");
    expect(forms("Neue Aula, Festsaal").at(-1)).toBe("Festsaal");
    // The central data's "Seminarraum 331 (WiWi Sem Mohl)" (`roomName`: "WiWi Sem Mohl, Seminarraum 331") read "WiWi Sem Mohl
    // 331", one long name; the same building's "Seminarraum E 03 (WiWi Sem Mohl)" reads "Seminarraum E 03".
    expect(forms("WiWi Sem Mohl, Seminarraum 331")).toEqual(["WiWi Sem Mohl, Seminarraum 331", "WiWi Sem Mohl, Seminarraum 331", "WiWi Sem Mohl, Seminarraum 331", "Seminarraum 331"]);
    expect(forms("Seminarraum E 03 (WiWi Sem Mohl)").at(-1)).toBe("Seminarraum E 03");
  });

  it("drops nested brackets whole (B180 Tutorium Gruppe 1 read \"HS 0.02)\", 16.11.)", () => {
    expect(forms("Hörsaal 0.02 (VG Wilhelmstraße - SSC (Student Service Center))").slice(1)).toEqual(["Hörsaal 0.02", "HS 0.02", "HS 0.02"]);
  });
});

describe("roomLines", () => {
  it("sets the room in the grid's form, at the box's size to the eye, or not at all (a room came out at half the size)", () => {
    expect(roomLines("Kupferbau, Hörsaal 21", 57, "regular", 2, "full")).toEqual(["Kupferbau,", "Hörsaal 21"]);
    expect(roomLines("Kupferbau, Hörsaal 21", PHONE, "regular", 1, "number")).toEqual([`HS${NBSP}21`]);
    // In a form too long for the lines the room isn't set: squeezed in, "Hörsaal 24" shrank on the Mac (92 %).
    expect(roomLines("Neue Aula, Hörsaal 10", 80, "regular", 1, "bare")).toBeNull();
    expect(roomLines("Seminarraum im Alten Physiologischen Institut", PHONE, "regular", 1, "number")).toBeNull();
  });

  it("keeps words whole before keeping the number on its word (\"Brechtbau / 037\", not \"Brecht- / bau 037\")", () => {
    expect(roomLines("Brechtbau, Raum 037", 54, "regular", 2, "number")).toEqual(["Brechtbau", "037"]);
    // Never a syllable break: where a word of the grid's form is wider than the line, the next form that keeps it whole (an
    // iPhone SE's column: "Brecht- / bau 037", "Seminar- / raum E 02" on the web, review 17.11.).
    expect(roomLines("Brechtbau, Raum 037", 52.5, "regular", 2, "number")).toEqual([`Raum${NBSP}037`]);
    // Narrower than "Raum 037" (an iPhone SE's 48.6 pt): the number on the next line whole, never past the box's edge.
    expect(roomLines("Brechtbau, Raum 037", 48, "regular", 2, "number")).toEqual(["Raum", "037"]);
    expect(roomLines("Brechtbau, Raum 037", 48, "regular", 1, "number")).toBeNull();
    expect(roomLines("Seminarraum E 02 (WiWi Sem Mohl)", 48, "regular", 2, "number")).toEqual(["Raum", `E${NBSP}02`]);
    expect(roomLines("Kupferbau, Hörsaal 21", 50, "regular", 2, "short")).toEqual([`HS${NBSP}21`]);
    // A word that fits stays in the grid's form, on the next line whole.
    expect(roomLines("Seminarraum E 02 (WiWi Sem Mohl)", 72, "regular", 2, "number")).toEqual(["Seminarraum", `E${NBSP}02`]);
    // A room with no number and a word too wide is left to the sheet.
    expect(roomLines("Fakultätssitzungsraum (WiWi Naukler)", 64, "regular", 2, "number")).toBeNull();
    // "Raum" only before a room's number: the central data's "… und 6 weitere Räume" read "Raum / und 6 / weitere / Räume",
    // "0.04 Seminarraum 1" would read "Raum Seminarraum 1" (review 17.11.). Too long for a phone's column, they go to the sheet;
    // an iPad Air's column writes them as they are.
    expect(roomLines("Fakultätssitzungsraum (WiWi Naukler) und 6 weitere Räume", PHONE, "regular", 4, "number")).toBeNull();
    expect(roomLines("Fakultätssitzungsraum (WiWi Naukler) und 6 weitere Räume", 127, "regular", 3, "number")).toEqual(["Fakultätssitzungsraum", `und${NBSP}6 weitere Räume`]);
    expect(roomLines("0.04 Seminarraum 1 (Nauklerstr. 35)", PHONE, "regular", 3, "number")).toBeNull();
    // A room number with or without its letter's space keeps "Raum".
    expect(roomLines("Werner-Diez-Raum E 07 (WiWi Sem Mohl)", PHONE, "regular", 2, "number")).toEqual(["Raum", `E${NBSP}07`]);
    expect(roomLines("PC-Labor (großer Pool) 008 (WiWi Naukler)", PHONE, "regular", 2, "number")).toEqual(["PC-Labor", "008"]);
    // A moved session's new room, in the bold of the warning: "HS 25" whole.
    expect(roomLines("Kupferbau, Hörsaal 25", 45, "bold", 2, "number")).toEqual([`HS${NBSP}25`]);
  });

  it("puts the kind ahead of the room where both fit (a shared box: its grey fill doesn't say lecture or exercise)", () => {
    expect(roomLines("Kupferbau, Hörsaal 24", 157, "regular", 1, "short", "Vorlesung")).toEqual([`Vorlesung · Kupferbau, HS${NBSP}24`]);
    expect(roomLines("Kupferbau, Hörsaal 24", 126, "regular", 1, "short", "Vorlesung")).toEqual([`Kupferbau, HS${NBSP}24`]);
    expect(roomLines("Kupferbau, Hörsaal 24", 126, "regular", 1, "number", "Vorlesung")).toEqual([`Vorlesung · HS${NBSP}24`]);
  });
});

describe("a module's name in a box", () => {
  it("has shorter forms: without brackets, then the title before its subtitle", () => {
    expect(nameForms("Mathe")).toEqual(["Mathe"]);
    expect(nameForms("Einführung in die Betriebswirtschaftslehre (für Lehramtsstudierende)")).toEqual([
      "Einführung in die Betriebswirtschaftslehre (für Lehramtsstudierende)",
      "Einführung in die Betriebswirtschaftslehre",
    ]);
    expect(nameForms("Managerial Accounting: Control Systems, Top Executives, and Ethics")).toEqual([
      "Managerial Accounting: Control Systems, Top Executives, and Ethics",
      "Managerial Accounting",
    ]);
    expect(nameForms("Organisation - Grundlagen: Entscheidungs-, Informations- und Organisationsprobleme").at(-1)).toBe("Organisation");
  });

  it("shows its first words where no form fits, never ending on \"in\" or half a word, never with \"…\"", () => {
    expect(nameHead("Advanced Topics in Data Science in Business and Economics", PHONE, "semibold", 3)).toEqual(["Advanced", "Topics in", "Data"]);
    expect(nameHead("Advanced Topics in Data Science in Business and Economics", PHONE, "semibold", 2)).toEqual(["Advanced", "Topics"]);
    // Never half a word: "Jahresab-" alone in a 45-minute box read as a fragment (review 17.11.); the caller says the code.
    expect(nameHead("Jahresabschluss", PHONE, "semibold", 1)).toEqual([]);
    expect(nameHead("Jahresabschluss", PHONE, "semibold", 2)).toEqual(["Jahres-", "abschluss"]);
    expect(nameHead("Global Strategy", PHONE, "semibold", 1)).toEqual(["Global"]);
    // Nor on a line of "und" alone, nor on a compound's first half (six titles in an iPad's shared box, review 17.11.).
    expect(nameHead("Grundlagen der Wirtschaftsinformatik und des Informationsmanagements", 122, "semibold", 3)).toEqual(["Grundlagen der", "Wirtschaftsinformatik"]);
    expect(nameHead("Methoden der empirischen Wirtschafts- und Sozialforschung", 122, "semibold", 3)).toEqual(["Methoden der", "empirischen"]);
  });
});
