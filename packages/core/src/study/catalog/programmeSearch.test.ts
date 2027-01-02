import { describe, expect, it } from "vitest";
import { searchProgrammes } from "./programmeSearch";
import type { UniversityProgramme } from "./universityProgrammes";

const names = (query: string, limit = 50) => searchProgrammes(query, limit).hits.map((programme) => programme.name);

/** An invented list, so a test of ranking doesn't move with the university's. */
const LIST: readonly UniversityProgramme[] = [
  { name: "B.Sc. Psychologie", inApp: null },
  { name: "M.Sc. Psychologie", inApp: null },
  { name: "M.Sc. Schulpsychologie", inApp: null },
  { name: "B.A. Psychologische Studien", inApp: null },
  { name: "B.Sc. Geoökologie", inApp: null },
  { name: "M.A. Medienwissenschaft", inApp: null },
  { name: "M.Ed. Lehramt Gymnasium, Fach Mathematik", inApp: null },
];
const inList = (query: string) => searchProgrammes(query, 50, LIST).hits.map((programme) => programme.name);

describe("searchProgrammes", () => {
  it("finds nothing for an empty query or a programme Tübingen doesn't have", () => {
    expect(searchProgrammes("  ")).toEqual({ hits: [], more: 0 });
    expect(names("Biotechnologie")).toEqual([]);
  });

  it("ignores case, accents and umlauts, written out or not", () => {
    expect(names("geoökologie")).toContain("B.Sc. Geoökologie");
    expect(names("GEOOEKOLOGIE")).toContain("B.Sc. Geoökologie");
    expect(names("geookologie")).toContain("B.Sc. Geoökologie");
    expect(names("Ägyptologie")).toEqual(names("aegyptologie"));
  });

  it("finds a word from its start, and inside a compound from four letters on", () => {
    expect(inList("psych")).toEqual([
      "B.Sc. Psychologie",
      "M.Sc. Psychologie",
      "B.A. Psychologische Studien",
      "M.Sc. Schulpsychologie",
    ]);
    expect(names("informatik")).toEqual(
      expect.arrayContaining(["B.Sc. Informatik", "B.Sc. Medieninformatik", "B.Sc. Bioinformatik"]),
    );
    // Three letters only from a word's start: "sch" is in no word's middle.
    expect(inList("sch")).toEqual(["M.Sc. Schulpsychologie"]);
  });

  it("finds a compound by the stem a word ending in e joins it with", () => {
    expect(names("Geschichte").slice(0, 4)).toEqual(
      expect.arrayContaining(["B.A. Geschichtswissenschaft", "M.A. Geschichtswissenschaft"]),
    );
    expect(names("sprache")).toEqual(
      expect.arrayContaining(["B.A. Allgemeine Sprachwissenschaft", "M.A. Romanische Sprachwissenschaft"]),
    );
  });

  it("finds Lehramt subjects by the short and the English name students type", () => {
    expect(names("nwt")).toEqual(
      expect.arrayContaining(["B.Ed. Lehramt Gymnasium, Fach Naturwissenschaft und Technik"]),
    );
    expect(names("latin")).toEqual(expect.arrayContaining(["B.Ed. Lehramt Gymnasium, Fach Latein"]));
    expect(names("catholic theology")).toEqual(
      expect.arrayContaining(["M.Ed. Lehramt Gymnasium, Fach Katholische Theologie"]),
    );
  });

  it("finds the theologies and Religionswissenschaft by the words students say, the nearest degree first", () => {
    expect(names("katholisch").slice(0, 3)).toEqual([
      "B.A. Katholische Theologie",
      "Magister Theologiae Katholische Theologie",
      "Theologische Hauptprüfung Katholische Theologie",
    ]);
    expect(names("Islam")).toEqual(
      expect.arrayContaining([
        "B.A. Islamische Theologie (Hauptfach)",
        "M.A. Islamische Praktische Theologie für Seelsorge und Soziale Arbeit",
        "Nebenfach Islamische Theologie (Bachelor)",
      ]),
    );
    expect(names("Reli")[0]).toBe("B.A. Religionswissenschaft");
    expect(names("Reli")).toEqual(expect.arrayContaining(["B.A. Katholische Theologie", ...names("Theologie")]));
    // Both five-year degrees carry the title: who searches for it must see the two to tell them apart.
    const fiveYears = ["Magister Theologiae Katholische Theologie", "Theologische Hauptprüfung Katholische Theologie"];
    expect(names("Magister")).toEqual(fiveYears);
    expect(names("Mag. theol.")).toEqual(fiveYears);
    for (const own of ["Magister Theologiae (Theologische Hauptprüfung)", "Priester", "Diözese"])
      expect(names(own), own).toEqual(fiveYears.slice(1));
    expect(names("Theologie Nebenfach")).not.toContain("B.A. Katholische Theologie");
    expect(names("Islamische Theologie").some((name) => name.includes("Katholische"))).toBe(false);
  });

  it("wants every word typed", () => {
    expect(names("psychologie klinisch")).toEqual([
      "M.Sc. Psychologie mit Schwerpunkt Klinische Psychologie und Psychotherapie",
    ]);
    expect(names("lehramt mathe")).toEqual(
      expect.arrayContaining(["B.Ed. Lehramt Gymnasium, Fach Mathematik", "M.Ed. Lehramt Gymnasium, Fach Mathematik"]),
    );
  });

  it("reads a degree with its dot as that degree, and Bachelor or Master as any of theirs", () => {
    expect(inList("M.Sc. psych")).toEqual(["M.Sc. Psychologie", "M.Sc. Schulpsychologie"]);
    expect(inList("msc psych")).toEqual(inList("M. Sc. psych"));
    expect(inList("B.A.")).toEqual(["B.A. Psychologische Studien"]);
    // The whole word before the compound that holds it.
    expect(inList("master psychologie")).toEqual(["M.Sc. Psychologie", "M.Sc. Schulpsychologie"]);
    // Without its dots "med" is a word like any other: the start of Medienwissenschaft, not the Master of Education.
    expect(inList("med")).toEqual(["M.A. Medienwissenschaft"]);
    expect(inList("M.Ed.")).toEqual(["M.Ed. Lehramt Gymnasium, Fach Mathematik"]);
    expect(inList("MEd")).toEqual(["M.Ed. Lehramt Gymnasium, Fach Mathematik"]);
    expect(names("BEd Deutsch")).toContain("B.Ed. Lehramt Gymnasium, Fach Deutsch");
    expect(names("MEd Mathematik")).toContain("M.Ed. Lehramt Gymnasium, Fach Mathematik");
    expect(names("bed deutsch")).toContain("B.Ed. Lehramt Gymnasium, Fach Deutsch");
    expect(inList("BA")).toEqual(["B.A. Psychologische Studien"]);
    expect(inList("B A")).toEqual(["B.A. Psychologische Studien"]);
    expect(inList("MA")).toEqual(["M.A. Medienwissenschaft"]);
    expect(inList("M A")).toEqual(["M.A. Medienwissenschaft"]);
    // Uppercase BA/MA ask for that degree rather than Bachelor/Mathematik; lowercase/title-case prefixes still match words.
    expect(names("BA")).toEqual(names("B.A."));
    expect(names("MA")).toEqual(names("M.A."));
    expect(names("BA")).not.toContain("B.Sc. Chemie");
    expect(names("MA")).not.toContain("B.Sc. Mathematik");
    expect(names("Ma")).toContain("B.Sc. Mathematik");
    expect(names("Ba")).toContain("B.Sc. Chemie");
  });

  it("knows common short forms and a name's initials", () => {
    expect(names("BWL")).toEqual(
      expect.arrayContaining([
        "Nebenfach Betriebswirtschaftslehre (Bachelor)",
        "B.Sc. International Business Administration",
      ]),
    );
    expect(names("vwl")).toEqual(
      expect.arrayContaining(["Nebenfach Volkswirtschaftslehre (Bachelor)", "M.Sc. Economics"]),
    );
    expect(names("EcoBA")).toEqual(["B.Sc. Economics and Business Administration"]);
    expect(names("IBA")).toContain("B.Sc. International Business Administration");
    expect(names("pir")).toEqual(["M.A. Peace Research and International Relations"]);
    expect(names("ML")).toContain("M.Sc. Machine Learning");
    expect(names("powi")).toContain("B.A. Politikwissenschaft");
    expect(names("MeWi")).toContain("M.A. Medienwissenschaft");
    expect(names("UFG")).toContain("M.A. Ur- und Frühgeschichtliche Archäologie");
    expect(names("klipp")).toEqual(["M.Sc. Psychologie mit Schwerpunkt Klinische Psychologie und Psychotherapie"]);
  });

  it("searches a shortened name's full one too", () => {
    expect(names("interfaith")).toContain("M.A. Theologien interreligiös - Interfaith Studies");
    expect(names("psychometrics")).toEqual(["M.Sc. Quantitative Data Science Methods"]);
  });

  it("finds a programme by its name in the other language, behind those that carry the word themselves", () => {
    expect(names("computer science")).toEqual(
      expect.arrayContaining(["B.Sc. Informatik", "M.Sc. Informatik / Computer Science"]),
    );
    expect(names("Psychology")).toEqual(expect.arrayContaining(["B.Sc. Psychologie", "M.Sc. Psychologie"]));
    expect(names("bachelor physics")[0]).toBe("B.Sc. Physik");
    expect(names("Betriebswirtschaftslehre")).toContain("B.Sc. International Business Administration");
    expect(names("Volkswirtschaftslehre")).toContain("B.Sc. Economics and Business Administration");
    // The faculty's own word, in both numbers, finds its programmes before the Lehramt subject that is named so.
    for (const query of ["Wirtschaftswissenschaft", "Wirtschaftswissenschaften"]) {
      expect(names(query)).toContain("B.Sc. Economics and Business Administration");
      expect(names(query).at(-1)).toMatch(/Lehramt .* Wirtschaftswissenschaft$/);
    }
    expect(names("health promotion")).toEqual(["B.Sc. Sportwissenschaft mit dem Profil Gesundheitsförderung"]);
    // The Profil's name until the PO 2018, which its older students still use.
    expect(names("Sportpublizistik")).toEqual(["B.Sc. Sportwissenschaft mit dem Profil Medien und Kommunikation"]);
    expect(names("sports science")).toContain("B.Sc. Sportwissenschaft mit dem Profil Coaching im Sport");
    // The subject as a whole word only: Schulpsychologie is none.
    expect(inList("psychology")).toEqual(["B.Sc. Psychologie", "M.Sc. Psychologie"]);
  });

  it("says how many matches it left out", () => {
    const all = searchProgrammes("M.Sc.", 1000).hits.length;
    expect(searchProgrammes("M.Sc.", 8)).toMatchObject({ more: all - 8 });
    expect(searchProgrammes("M.Sc.", 8).hits).toHaveLength(8);
  });
});
