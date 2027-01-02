import {
  bundledCatalog,
  catalogOf,
  examProcedureOf,
  moduleProcedureOf,
  type ExamProcedure,
} from "@studium-autopilot/core";
import { describe, expect, it } from "vitest";
import { examRuleGroups, illnessLine, inspectionLine, partRuleLines } from "./examRules";

const procedureOf = (catalogId: string) => examProcedureOf(catalogId) as ExamProcedure;
const plain = (text: string) => text.replace(/\u00a0/g, " ");

// Rule lines keep "2. Semester" together with a no-break space (`ruleLine`); the tests read them with plain spaces.
const textsOf = (title: string, catalogId: string) => {
  const procedure = examProcedureOf(catalogId);
  if (!procedure) throw new Error(`no procedure for ${catalogId}`);
  return (
    examRuleGroups(procedure, bundledCatalog(catalogId))
      .find((group) => group.title === title)
      ?.lines.map((line) => line.text.replace(/\xa0/g, " ")) ?? []
  );
};
const retakeTexts = (catalogId: string) => textsOf("Wiederholen", catalogId);

describe("retake lines", () => {
  it("count each retake from the attempt before it where the general part says so (AT Physik B.Sc. 2013 § 27 Abs. 2)", () => {
    expect(retakeTexts("bsc-physik-po2013")).toContain(
      "Jede Wiederholung spätestens im 2. Semester nach dem vorangegangenen Fehlversuch, sonst 5,0",
    );
  });

  it("give M.Sc. Physik's own deadlines and both cases in words (BT 2025 § 8)", () => {
    const texts = retakeTexts("msc-physik-po2025");
    expect(
      texts.some((text) =>
        text.startsWith("1. Wiederholung spätestens im folgenden Semester, die 2. innerhalb von 6 Monaten"),
      ),
    ).toBe(true);
    expect(texts.some((text) => text.includes("sonst 5,0"))).toBe(false);
  });

  it("count from the attempt before it for Chemie (AT 2014 § 24 Abs. 2), from the first failure for Biochemie (AT 2014 § 24 Abs. 2)", () => {
    expect(retakeTexts("bsc-chemie-po2014")).toContain(
      "Jede Wiederholung spätestens im 2. Semester nach dem vorangegangenen Fehlversuch, sonst 5,0",
    );
    expect(retakeTexts("bsc-biochemie-po2014").some((text) => text.includes("vorangegangenen"))).toBe(false);
  });

  it("give M.Sc. Advanced Biochemistry its own deadlines, each in the semester after the attempt before (BT 2026 § 9)", () => {
    const texts = retakeTexts("msc-advanced-biochemistry-po2026");
    expect(texts).toContain("Jede Wiederholung spätestens im Semester nach dem vorangegangenen Fehlversuch, sonst 5,0");
    expect(texts.some((text) => text.includes("2. Semester") || text.includes("die 2. im 4."))).toBe(false);
  });

  it("speak of the one retake in the singular where the general part allows one (AT Biochemistry M.Sc. 2012)", () => {
    const texts = retakeTexts("msc-biochemistry-po2012");
    expect(texts).toContain("Höchstens 2 Versuche; bestandene Prüfungen können nicht wiederholt werden");
    expect(texts).toContain("Die Wiederholung spätestens im 2. Semester nach der Prüfung, sonst 5,0");
    expect(texts.some((text) => text.includes("Wiederholungen"))).toBe(false);
  });

  it("give Soziologie 2018 the second retake by the 4th semester after the exam, two after the first's (AT 2018 § 24 Abs. 2)", () => {
    for (const id of ["hf-soziologie-po2018", "nf-soziologie-po2018"]) {
      const texts = retakeTexts(id);
      expect(texts).toContain("1. Wiederholung spätestens im 2. Semester nach der Prüfung, die 2. im 4.; sonst 5,0");
      expect(texts.some((text) => text.startsWith("Wiederholungen spätestens"))).toBe(false);
    }
  });

  it("count from the attempt before it for the B.A. and the Nebenfach Erziehungswissenschaft (AT 2012 § 24 Abs. 2, AT Nebenfach 2012 § 23 Abs. 2)", () => {
    for (const catalogId of ["ba-erziehungswissenschaft-po2018", "nf-erziehungswissenschaft-po2018"]) {
      expect(retakeTexts(catalogId), catalogId).toContain(
        "Jede Wiederholung spätestens im 2. Semester nach dem vorangegangenen Fehlversuch, sonst 5,0",
      );
    }
  });

  it("keep counting from the exam for the Rahmenordnungen", () => {
    expect(retakeTexts("bsc-physik-po2022").some((text) => text.includes("vorangegangenen"))).toBe(false);
  });
});

describe("the last day to withdraw", () => {
  const withdrawal = (catalogId: string) =>
    examRuleGroups(procedureOf(catalogId), bundledCatalog(catalogId))[0]!.lines[0]!;

  const ordinance =
    "Ohne Grund abmelden: Der letzte Tag ist nicht sicher. Die Ordnung sagt: schriftliche Prüfungen bis 12 Werktage vorher, mündliche bis 4 Werktage vorher, Samstage zählen nicht.";

  it("is called uncertain in the B.Ed., with the ordinance's word and the page that contradicts it", () => {
    for (const [id, page] of [
      ["bed-informatik-po2021", "Website des Prüfungsamts"],
      ["bed-nwt-po2015", "Website des Prüfungsamts"],
      ["bed-chemie-po2025", "Website des Prüfungsamts"],
      ["bed-geographie-po2021", "Website des Prüfungsamts"],
      ["bed-mathematik-po2018", "Website des Prüfungsamts"],
      ["bed-physik-po2015", "Website des Prüfungsamts"],
      ["bed-biologie-po2015", "Website des Prüfungsamts"],
      ["bed-islamische-religionslehre-po2020", "Website des Zentrums für Islamische Theologie (Modulprüfungen)"],
    ] as const) {
      const line = withdrawal(id);
      expect(plain(line.text), id).toBe(
        `${ordinance} Die Uni nennt auf ihrer Website spätere Fristen. Frag dein Prüfungsamt, welche für dich gilt`,
      );
      expect(line.basis, id).toBeNull();
      expect(plain(line.sources), id).toContain("§ 25 Abs. 2");
      expect(plain(line.sources), id).toContain(page);
    }
  });

  it("cites only the ordinance for a B.Ed. subject whose office names no day", () => {
    for (const id of ["bed-latein-po2015", "bed-italienisch-po2022", "bed-deutsch-po2022", "bed-sport-po2026"]) {
      const line = withdrawal(id);
      expect(plain(line.text), id).toBe(`${ordinance} Frag dein Prüfungsamt, ob das für dich gilt`);
      expect(line.basis, id).toBeNull();
      expect(plain(line.sources), id).not.toContain("Website");
    }
  });

  it("is the ordinance's in the M.Ed.", () => {
    const line = withdrawal("med-latein-po2018");
    expect(plain(line.text)).toBe(
      "Ohne Grund abmelden: schriftliche Prüfungen bis 1 Werktag vorher, mündliche bis 6 Werktage vorher, Samstage zählen nicht",
    );
    expect(plain(line.basis ?? "")).toContain("laut § 25 Abs. 2");
  });

  it("is certain only for written exams in the M.Ed. Islamische Religionslehre, whose Zentrum names a later day for oral ones", () => {
    const [written, oral] = examRuleGroups(
      procedureOf("med-islamische-religionslehre-po2020"),
      bundledCatalog("med-islamische-religionslehre-po2020"),
    )[0]!.lines;
    expect(plain(written!.text)).toBe(
      "Ohne Grund abmelden: schriftliche Prüfungen bis 1 Werktag vorher, Samstage zählen nicht",
    );
    expect(plain(oral!.text)).toBe(
      "Ohne Grund von mündlichen Prüfungen abmelden: Der letzte Tag ist nicht sicher. Die Ordnung sagt: bis 6 Werktage vorher, Samstage zählen nicht. Die Uni nennt auf ihrer Website spätere Fristen. Frag dein Prüfungsamt, welche für dich gilt",
    );
    expect(oral!.basis).toBeNull();
  });
});

describe("exams the ordinance sets apart (B.Sc. Sportwissenschaft 2018)", () => {
  const medien = "bsc-sportwissenschaft-medien-und-kommunikation-po2018";

  it("name the Orientierungsprüfung's one retake beside the two of every other exam", () => {
    const texts = retakeTexts(medien);
    expect(texts[0]).toBe("Höchstens 3 Versuche; bestandene Prüfungen können nicht wiederholt werden");
    expect(texts.at(-1)).toBe(
      "Orientierungsprüfung (Grdl. Sport, Einf. MeWi): höchstens 2 Versuche, die Wiederholung spätestens im Semester nach der Prüfung. Bestanden sein muss die Orientierungsprüfung bis zum Ende des 3. Fachsemesters",
    );
  });

  it("name the one retake with the semester after next and the last study semester (AT Neuphilologie 2017 § 9)", () => {
    expect(retakeTexts("nf-anglistik-amerikanistik-po2016").at(-1)).toMatch(
      /^Orientierungsprüfung \(.+\): höchstens 2 Versuche, die Wiederholung spätestens im 2\. Semester nach der Prüfung\. Bestanden sein muss die Orientierungsprüfung bis zum Ende des 3\. Fachsemesters$/,
    );
  });

  it("say in words what the ordinance leaves open or rules by exam, without a number the module doesn't have", () => {
    for (const [id, text] of [
      [
        "hf-germanistik-po2012",
        "Orientierungsprüfung (Grdl. NDL, Grdl. Sprachw., Grdl. Mediäv.): Zwei der drei Module zählen dafür, und deren Prüfungen darfst du nur einmal wiederholen. Welche zwei das sind, legt die Ordnung nicht fest. Frag dein Prüfungsamt, bevor du mit einem 3. Versuch rechnest",
      ],
      [
        "nf-soziologie-po2018",
        "Orientierungsprüfung (Grdl. Soz.): Nur die Klausur zur Einführung in die Soziologie zählt dafür. Du darfst sie einmal wiederholen, im Semester nach der Prüfung, die andere Klausur des Moduls zweimal",
      ],
      [
        "ba-erziehungswissenschaft-po2018",
        "Orientierungsprüfung (Grdl. EW, Schwerpunkte): Wie oft du sie wiederholen darfst, sagt die Ordnung seit der Änderung von 2018 nicht mehr. Frag dein Prüfungsamt, bevor du mit einem 3. Versuch rechnest",
      ],
      [
        "hf-geschichtswissenschaft-po2012",
        "Orientierungsprüfung (Einf. Methodik, Einf. Antike, Einf. Mittelalt., Einf. Neuzeit): höchstens 2 Versuche, weil alle vier Grundmodule zur Zwischenprüfung gehören. Grundmodul 1 und das zweite Modul der Orientierungsprüfung wiederholst du im Semester nach der Prüfung, die übrigen spätestens im 2. Semester danach",
      ],
      [
        "nf-geschichtswissenschaft-po2012",
        "Orientierungsprüfung (Einf. Methodik, Einf. Antike, Einf. Mittelalt., Einf. Neuzeit): höchstens 2 Versuche, weil alle vier Grundmodule zur Zwischenprüfung gehören. Die Module der Orientierungsprüfung (12 CP) wiederholst du im Semester nach der Prüfung, die übrigen spätestens im 2. Semester danach",
      ],
    ] as const)
      expect(retakeTexts(id).at(-1), id).toBe(
        `${text}. Bestanden sein muss die Orientierungsprüfung bis zum Ende des 3. Fachsemesters`,
      );
  });

  it("name each part's Orientierungsprüfung where both parts share one general part", () => {
    const parts = ["hf-koreanistik-po2019", "nf-ethnologie-po2020"];
    const catalog = catalogOf({ programme: parts[0]!, parts });
    const lines = examRuleGroups(procedureOf(parts[0]!), catalog).find(({ title }) => title === "Wiederholen")!.lines;
    expect(lines.filter((line) => line.text.startsWith("Orientierungsprüfung"))).toHaveLength(2);
  });

  it("name the last study semester for the Orientierungsprüfung, not for each retake, where one of two modules each counts (B.Sc. Physik 2013, AT § 9 S. 3)", () => {
    expect(retakeTexts("bsc-physik-po2013").at(-1)).toMatch(
      /spätestens im Semester nach der Prüfung\. Bestanden sein muss die Orientierungsprüfung bis zum Ende des 3\. Fachsemesters$/,
    );
  });

  it("name the modules of another programme with its withdrawal days", () => {
    expect(textsOf("Abmelden und Rücktritt", medien).at(-1)).toMatch(
      /^Module anderer Studiengänge \(Einf\. MeWi, .+, Praxis Medien\) nach deren Ordnung, der AT B\.A\. Medienwissenschaft 2019: schriftliche Prüfungen bis 1 Werktag vorher, mündliche bis 3 Werktage vorher, Samstage zählen nicht$/,
    );
    expect(textsOf("Abmelden und Rücktritt", "bsc-sportwissenschaft-gesundheitsfoerderung-po2018")).toHaveLength(3);
  });

  it("give a period with exams of both programmes one illness line on both ordinances", () => {
    const catalog = bundledCatalog("bsc-sportwissenschaft-sportmanagement-po2018");
    const procedures = [{ procedure: procedureOf(catalog.id), parts: [] }];
    const used = ["SPW-BS18-8", "B180", "S100"].map((code) => moduleProcedureOf(catalog, code));
    const lines = partRuleLines(procedures, used, illnessLine);
    expect(lines.map((line) => [plain(line.text), plain(line.basis ?? "")])).toEqual([
      [
        "Krank: unverzüglich zurücktreten, mit ärztlichem Attest",
        "laut § 27 Abs. 2 AT B.Sc. Sportwissenschaft 2018 und § 22 Abs. 2 und 4 BRPO 2021",
      ],
    ]);
  });
});

describe("illnessLine", () => {
  it("gives the certificate's days as the department counts them, on its basis, else the ordinance's word", () => {
    const ecoba = illnessLine(procedureOf("ecoba-po2023"));
    expect(plain(ecoba.text)).toBe("Krank: sofort zurücktreten, Attest innerhalb von 3 Werktagen");
    expect(ecoba.basis).toBe("laut FAQ der Studienfachberatung");
    const psychologie = illnessLine(procedureOf("bsc-psychologie-po2026"));
    expect(plain(psychologie.text)).toBe("Krank: sofort zurücktreten, Attest bis zum 3. Tag nach der Prüfung");
    expect(psychologie.text).toContain("3.\u00a0Tag");
    expect(psychologie.basis).toBe("laut Website des Fachbereichs");
    expect(psychologie.sources).toContain("§\u00a022 Abs.\u00a02 und 4 BRPO\u00a02021");
    expect(plain(illnessLine(procedureOf("msc-psychologie-po2024")).text)).toBe(
      "Krank: sofort zurücktreten, Attest bis zum 3. Tag nach der Prüfung",
    );
    const informatik = illnessLine(procedureOf("bsc-informatik-po2021"));
    expect(plain(informatik.text)).toBe("Krank: sofort zurücktreten, Attest innerhalb von 3 Werktagen");
    expect(informatik.basis).toBe("laut Website des Fachbereichs");
    expect(plain(informatik.sources)).toContain("§ 22 Abs. 2 und 4 BRPO 2021");
    expect(plain(informatik.sources)).toContain("Website des Fachbereichs (Anmeldemodalitäten)");
    expect(plain(illnessLine(procedureOf("msc-machine-learning-po2021")).text)).toBe(
      "Krank: sofort zurücktreten, Attest innerhalb von 3 Werktagen",
    );
    const biologie = illnessLine(procedureOf("bsc-biologie-po2024"));
    expect(plain(biologie.text)).toBe("Krank: sofort zurücktreten, Attest innerhalb von 3 Werktagen");
    expect(biologie.basis).toBe("laut FAQ des Fachbereichs");
    expect(plain(biologie.sources)).toContain("§ 22 Abs. 2 und 4 BRPO 2021");
    expect(plain(biologie.sources)).toContain("FAQ des Fachbereichs (Studium allgemein)");
    for (const id of ["bed-biologie-po2024", "med-biologie-po2024"]) {
      const lehramtBio = illnessLine(procedureOf(id));
      expect(plain(lehramtBio.text), id).toBe("Krank: sofort zurücktreten, Attest innerhalb von 3 Werktagen");
      expect(lehramtBio.basis, id).toBe("laut FAQ des Fachbereichs");
    }
    expect(illnessLine(procedureOf("med-wirtschaftswissenschaft-po2018")).text).toBe(
      "Krank: unverzüglich zurücktreten, mit ärztlichem Attest",
    );
  });

  it("tells a law student which certificate doesn't do, and that the Staatsprüfung has rules of its own", () => {
    const law = procedureOf("stex-rechtswissenschaft-po2019");
    expect(plain(illnessLine(law).text)).toContain(
      "eine Arbeitsunfähigkeitsbescheinigung reicht in der Regel nicht aus",
    );
    const adjusted = textsOf("Nachteilsausgleich", "stex-rechtswissenschaft-po2019")[0];
    expect(adjusted).toMatch(/mindestens eine Woche vor der Prüfung\. Für die Staatsprüfung/);
  });
});

describe("partRuleLines: a degree whose parts follow different general parts", () => {
  // Invented: an EcoBA Hauptfach (BRPO 2021, the FAQ's 3 Werktage) beside a Physik Nebenfach under the M.Sc. Physik's MRPO.
  const brpo = procedureOf("ecoba-po2023");
  const mrpo = procedureOf("msc-physik-po2025");
  const both = [
    { procedure: brpo, parts: ["EcoBA"] },
    { procedure: mrpo, parts: ["Physik"] },
  ];

  it("gives each part's own illness rule, led by its name, where they differ", () => {
    const lines = partRuleLines(both, [brpo, mrpo, brpo], illnessLine);
    expect(lines.map((line) => plain(line.text))).toEqual([
      "EcoBA · Krank: sofort zurücktreten, Attest innerhalb von 3 Werktagen",
      "Physik · Krank: unverzüglich zurücktreten, mit ärztlichem Attest",
    ]);
    expect(lines[1]?.basis).toBe(illnessLine(mrpo).basis);
  });

  it("says a rule both parts share once, on both bases", () => {
    const krpo = {
      ...mrpo,
      id: "other-at",
      name: "AT 2017",
      illness: { ...mrpo.illness, sources: [{ kind: "ordinance" as const, doc: "AT 2017", ref: "§ 25 Abs. 2" }] },
    };
    const lines = partRuleLines([both[1]!, { procedure: krpo, parts: ["Anglistik"] }], [mrpo, krpo], illnessLine);
    expect(lines).toHaveLength(1);
    expect(plain(lines[0]!.text)).toBe("Krank: unverzüglich zurücktreten, mit ärztlichem Attest");
    expect(plain(lines[0]!.basis ?? "")).toBe(`${plain(illnessLine(mrpo).basis ?? "")} und § 25 Abs. 2 AT 2017`);
  });

  it("shows only the rules of the period's own exams, unnamed where those follow one general part", () => {
    expect(partRuleLines(both, [mrpo], illnessLine)).toEqual([illnessLine(mrpo)]);
    expect(partRuleLines(both, [null], illnessLine)).toEqual([]);
  });

  it("names the part whose inspection time it gives where the other part's rules set none", () => {
    const none = { ...mrpo, id: "no-time", inspection: { ...mrpo.inspection, withinWeeks: null } };
    const timed = { ...brpo, inspection: { ...brpo.inspection, withinWeeks: 4 } };
    const lines = partRuleLines(
      [
        { procedure: timed, parts: ["EcoBA"] },
        { procedure: none, parts: ["Physik"] },
      ],
      [timed, none],
      inspectionLine,
    );
    expect(lines.map((line) => plain(line.text))).toEqual([
      "EcoBA · Einsicht in der Regel innerhalb von 4 Wochen nach dem Ergebnis",
    ]);
  });

  it("leaves a single programme's line as it is", () => {
    expect(partRuleLines([{ procedure: brpo, parts: [] }], [brpo], illnessLine)).toEqual([illnessLine(brpo)]);
  });
});
