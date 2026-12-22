import { describe, expect, it } from "vitest";
import { isModuleCode, moduleCodeInText, startsWithCode } from "./moduleCode";
import { CODE_SHAPES } from "./moduleCodeShapes";

describe("isModuleCode", () => {
  it("accepts the catalogue's forms", () => {
    for (const code of [
      "B110",
      "SQ100",
      "DS320",
      "BA302",
      "B3X1",
      "E371A",
      "CM5_02",
      "MA5_10",
      "WE4_01",
      "QDS-FO1",
      "QDS-EC1a",
      "QDS-EC10",
      "QDS-MT",
    ]) {
      expect(isModuleCode(code), code).toBe(true);
    }
  });

  it("rejects anything else", () => {
    for (const code of [
      "b110",
      "B11",
      "B1100",
      "WS26",
      "ABCDE100",
      " B110",
      "CM5_2",
      "MA6_02",
      "WE5_01",
      "QDS-F1",
      "QDS-FO123",
      "QDS-MX",
    ]) {
      expect(isModuleCode(code), code).toBe(false);
    }
  });
});

describe("moduleCodeInText", () => {
  it("finds the first code in free text", () => {
    expect(moduleCodeInText("Klausur B110")).toBe("B110");
    expect(moduleCodeInText("SQ100-Kurs")).toBe("SQ100");
    expect(moduleCodeInText("Übung S110, danach E101")).toBe("S110");
    expect(moduleCodeInText("Masterkolloquium CM5_02 (WS 2026/27)")).toBe("CM5_02");
    expect(moduleCodeInText("QDS-EC1a Econometrics I")).toBe("QDS-EC1a");
  });

  it('finds a Biology Master\'s code behind the "Bio-" its handbooks print before it', () => {
    expect(moduleCodeInText("Bio-BEE-008 Field Work")).toBe("BEE-008");
    expect(moduleCodeInText("BEE-008 Field Work")).toBe("BEE-008");
    expect(moduleCodeInText("Bio-MIB-207 Microbiome Study")).toBe("MIB-207");
    expect(moduleCodeInText("Bio-MIB Mikrobiologie")).toBe("Bio-MIB");
    expect(moduleCodeInText("Bio-FBB01 Schwerpunktmodul")).toBe("Bio-FBB01");
    // A dash and a number that isn't a Master's three digits keeps the B.Sc. code (a course's group, say).
    expect(moduleCodeInText("Bio-FBB01-2 Kurs")).toBe("Bio-FBB01");
    expect(moduleCodeInText("Bio-MIB-2 Übung")).toBe("Bio-MIB");
    expect(moduleCodeInText("Bio-FBB01-2026 Kurs")).toBe("Bio-FBB01");
    expect(moduleCodeInText("Bio-MIB-2026 Kurs")).toBe("Bio-MIB");
    expect(moduleCodeInText("Bio-FBB01-207 Kurs")).toBe("Bio-FBB01");
  });

  it("ignores codes inside longer tokens and semester names", () => {
    expect(moduleCodeInText("XB1100")).toBeNull();
    expect(moduleCodeInText("WS26/27 SS2027")).toBeNull();
    expect(moduleCodeInText("Raum 101")).toBeNull();
  });

  it("takes a code only as a word of its own: a letter beside it, lowercase, umlaut or ß, makes it part of another word", () => {
    expect(moduleCodeInText("B100a Übung")).toBeNull();
    expect(moduleCodeInText("Bio-BMZtest")).toBeNull();
    expect(moduleCodeInText("ÜB110 Einführung")).toBeNull();
    expect(moduleCodeInText("ÜB110 Einführung".normalize("NFD"))).toBeNull();
    expect(moduleCodeInText("Klausur B110ß")).toBeNull();
    expect(startsWithCode("OC1\u0308 Übung", "OC1")).toBe(false);
    expect(startsWithCode("B110\u0308 Übung", "B110")).toBe(false);
    expect(moduleCodeInText("Tutoriumb110 und SQ100x")).toBeNull();
    // M.Sc. KliPP's codes end in capitals (M_KliPP_S); a title's word running on from one is another word.
    expect(moduleCodeInText("M_KliPP_Seminar Psychotherapie")).toBeNull();
    expect(moduleCodeInText("M_KliPP_S: Seminar Psychotherapie")).toBe("M_KliPP_S");
    // The Informatik Masters' small letter makes another module; a second one makes no code.
    expect(moduleCodeInText("INFO-4317a Advanced Computer Architecture")).toBe("INFO-4317a");
    expect(moduleCodeInText("INFO-4317ab Übung")).toBeNull();
  });

  it("still finds codes between punctuation, as WiWi's titles write them", () => {
    expect(moduleCodeInText("B180-1 Jahresabschluss")).toBe("B180");
    expect(moduleCodeInText("Übung_B110/S110")).toBe("B110");
    expect(moduleCodeInText("Gruppe (SQ100), Raum 2")).toBe("SQ100");
    expect(moduleCodeInText("Klausur: E371A.")).toBe("E371A");
    expect(moduleCodeInText("Bio-BMZ: Zellbiologie")).toBe("Bio-BMZ");
  });
});

describe("code shapes", () => {
  it("accept their examples, and only the distinctive ones are found in free text", () => {
    for (const shape of CODE_SHAPES) {
      for (const code of shape.examples) {
        expect(isModuleCode(code), code).toBe(true);
        expect(moduleCodeInText(`Übung ${code} (WS 2026/27)`), code).toBe(shape.inText ? code : null);
      }
    }
  });

  it("never take words, semesters or rooms for codes", () => {
    for (const text of ["Vorlesung", "WS 2026/27", "SoSe26", "Raum 0.01", "Mo 10:15", "Gruppe A", "Tutorium 2"]) {
      expect(isModuleCode(text), text).toBe(false);
      expect(moduleCodeInText(text), text).toBeNull();
    }
  });
});
