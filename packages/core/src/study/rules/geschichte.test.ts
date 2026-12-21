/**
 * Geschichte as a Lehramt subject (B.Ed. 2015, M.Ed. 2018) and Geschichtswissenschaft as Hauptfach and Nebenfach of the B.A.
 * (2024), each part on its own with invented students: a complete plan passes, a typical mistake fails, and a small transcript
 * gives the Fachnote worked out by hand from the part's Besonderer Teil; then a B.A. and a B.Ed. degree with a Gesamtnote across
 * their parts.
 */
import { describe, expect, it } from "vitest";
import bedJson from "../../../data/catalogs/bed-geschichte-po2015.json";
import hfJson from "../../../data/catalogs/hf-geschichtswissenschaft-po2024.json";
import medJson from "../../../data/catalogs/med-geschichte-po2018.json";
import nfJson from "../../../data/catalogs/nf-geschichtswissenschaft-po2024.json";
import { catalogOf } from "../catalog/degree";
import type { ModuleState } from "../plan/status";
import { atMed } from "../regulations/lehramtSources";
import { studyRulesOf } from "../regulations/registry";
import type { OwnCourse } from "./ects";
import { overallGrade } from "./grade";
import { planCheck } from "./plan";
import type { ProgrammeCatalog } from "./types";

const bed = bedJson as unknown as ProgrammeCatalog;
const med = medJson as unknown as ProgrammeCatalog;
const hf = hfJson as unknown as ProgrammeCatalog;
const nf = nfJson as unknown as ProgrammeCatalog;

const planned = (code: string): ModuleState => ({ code, status: "planned" });
const passed = (code: string, grade?: number): ModuleState => ({
  code,
  status: "passed",
  ...(grade !== undefined ? { grade } : {}),
});
const keySkills = (ects: number): OwnCourse => ({
  id: `uek${ects}`,
  title: "Kurs",
  ects,
  passed: true,
  block: "keySkills",
});
const failing = (check: ReturnType<typeof planCheck>) =>
  check.blocks.filter((b) => b.state !== "ok").map((b) => [b.block, b.state]);

describe("B.Ed. Geschichte, PO 2015 as amended 2018", () => {
  const basics = [
    "Gesch_BE_GM_1",
    "Gesch_BE_GM_2",
    "Gesch_BE_GM_3",
    "Gesch_BE_GM_4",
    "Gesch_BE_GM_5",
    "Gesch_BE_AM_H3",
  ];

  it("passes the five Grundmodule, one premodern Aufbaumodul and the Neuzeit one; the thesis only where it is written here", () => {
    expect(planCheck(bed, [...basics, "Gesch_BE_AM_H2"].map(planned), [], "withoutThesis").ok).toBe(true);
    expect(planCheck(bed, [...basics, "Gesch_BE_AM_H1", "Gesch_BE_PM"].map(planned), [], "withThesis").ok).toBe(true);
  });

  it("fails with both premodern Aufbaumodule: only one of them counts", () => {
    const states = [...basics.filter((code) => code !== "Gesch_BE_AM_H3"), "Gesch_BE_AM_H1", "Gesch_BE_AM_H2"].map(
      planned,
    );
    expect(failing(planCheck(bed, states, [], "withoutThesis"))).toEqual([["premodernAdvanced", "over"]]);
  });

  it("counts GM_2 to GM_5 once and the Aufbaumodule twice, leaves GM_1 and the thesis out and cuts to one decimal", () => {
    const transcript = [
      passed("Gesch_BE_GM_1", 4.0),
      passed("Gesch_BE_GM_2", 2.0),
      passed("Gesch_BE_GM_3", 1.7),
      passed("Gesch_BE_GM_4", 2.3),
      passed("Gesch_BE_GM_5", 1.3),
      passed("Gesch_BE_AM_H1", 1.0),
      passed("Gesch_BE_AM_H3", 2.7),
      passed("Gesch_BE_PM", 5.0),
    ];
    // (2,0 + 1,7 + 2,3 + 1,3 + 2 · 1,0 + 2 · 2,7) / 8 = 14,7 / 8 = 1,8375, cut to 1,8.
    const grade = overallGrade(bed, transcript, "withThesis");
    expect(grade.missing).toEqual([]);
    expect(grade.grade).toBe(1.8);
  });

  it("has no Orientierungsprüfung, all exams by the 12th semester and no Zusatzleistungen", () => {
    expect(bed.rules.withoutThesis?.orientation).toBeUndefined();
    expect(studyRulesOf("bed-geschichte-po2015")).toMatchObject({
      allExamsBy: { studySemester: 12 },
      additional: { maxEcts: 0 },
    });
  });

  it("names the later deadline for an ancient language the Abitur doesn't show (AT B.Ed. § 1 Abs. 8)", () => {
    const deadline = studyRulesOf("bed-geschichte-po2015")?.allExamsBy;
    expect(deadline?.wording).toContain("Latinum oder Graecum");
    expect(deadline?.sources.map((source) => source.ref)).toContain("§ 1 Abs. 8 S. 1, 3 und 4");
    const master = studyRulesOf("med-geschichte-po2018")?.allExamsBy;
    expect(master).toMatchObject({ studySemester: 8 });
    expect(master?.wording).toContain("Latinum");
  });
});

describe("M.Ed. Geschichte, PO 2018", () => {
  const all = ["Gesch_ME_AM_1", "Gesch_ME_AM_2", "Gesch_ME_AM_3", "Gesch_ME_AM_4"];

  it("passes the four Aufbaumodule, with the Masterarbeit where it is written here", () => {
    expect(planCheck(med, all.map(planned), [], "withoutThesis").ok).toBe(true);
    expect(planCheck(med, [...all, "Gesch_ME_AB"].map(planned), [], "withThesis").ok).toBe(true);
  });

  it("weights AM_1 to AM_3 20 % each and AM_4 40 %, without the Masterarbeit, cut to one decimal", () => {
    const transcript = [
      passed("Gesch_ME_AM_1", 1.0),
      passed("Gesch_ME_AM_2", 2.0),
      passed("Gesch_ME_AM_3", 3.0),
      passed("Gesch_ME_AM_4", 1.3),
      passed("Gesch_ME_AB", 4.0),
    ];
    // 0,2 · 1,0 + 0,2 · 2,0 + 0,2 · 3,0 + 0,4 · 1,3 = 1,72, cut to 1,7.
    expect(overallGrade(med, transcript, "withThesis").grade).toBe(1.7);
  });
});

describe("the M.Ed. Masterarbeit in Geschichte", () => {
  it("asks the Schulpraxissemester passed next to the BT's own condition (AT M.Ed. § 15 S. 1 Nr. 4), as the AT asks of every subject", () => {
    for (const id of ["med-geschichte-po2018"]) {
      const admission = studyRulesOf(id)?.thesis?.admission;
      expect(admission?.wording).toMatch(/Schulpraxissemester bestanden$/);
      expect(admission?.sources).toEqual(expect.arrayContaining([atMed("§ 15 Nr. 4"), atMed("§ 15 Nr. 5")]));
    }
  });
});

describe("B.A. Geschichtswissenschaft, Hauptfach, PO 2024", () => {
  const grund = ["Gesch_BA_GM_1", "Gesch_BA_GM_2", "Gesch_BA_GM_3", "Gesch_BA_GM_4"];
  const complete = [...grund, "Gesch_BA_WB", "Gesch_BA_AM_1", "Gesch_BA_AM_3", "Gesch_BA_PM"];

  it("passes the Grundmodule, the Wahlbereich, two Aufbaumodule, the thesis and 21 CP überfachliche Kompetenzen: 120 CP", () => {
    const check = planCheck(hf, complete.map(planned), [keySkills(15), keySkills(6)], "standard");
    expect(failing(check)).toEqual([]);
    expect(check.ok).toBe(true);
  });

  it("fails with all three Aufbaumodule and the überfachliche Kompetenzen missing", () => {
    const check = planCheck(hf, [...complete, "Gesch_BA_AM_2"].map(planned), [], "standard");
    expect(failing(check)).toEqual([
      ["advanced", "over"],
      ["keySkills", "under"],
    ]);
  });

  it("weights GM_1 to GM_4 10 % each, the Aufbaumodule 40 % and the thesis 20 %, cut to two decimals", () => {
    const transcript = [
      passed("Gesch_BA_GM_1", 1.0),
      passed("Gesch_BA_GM_2", 2.0),
      passed("Gesch_BA_GM_3", 2.3),
      passed("Gesch_BA_GM_4", 1.7),
      passed("Gesch_BA_WB"),
      passed("Gesch_BA_AM_1", 1.3),
      passed("Gesch_BA_AM_3", 2.0),
      passed("Gesch_BA_PM", 1.3),
    ];
    // 0,1 · (1,0 + 2,0 + 2,3 + 1,7) + 0,4 · (1,3 + 2,0) / 2 + 0,2 · 1,3 = 0,70 + 0,66 + 0,26 = 1,62.
    const grade = overallGrade(hf, transcript, "standard", [keySkills(21)]);
    expect(grade.missing).toEqual([]);
    expect(grade.grade).toBe(1.62);
  });

  it("sets no last semester and allows no Zusatzleistungen", () => {
    expect(studyRulesOf("hf-geschichtswissenschaft-po2024")).toMatchObject({
      allExamsBy: null,
      additional: { maxEcts: 0 },
    });
    expect(hf.part).toMatchObject({ frame: "krpo2021", role: "major", subject: "geschichte" });
  });
});

describe("B.A. Geschichtswissenschaft, Nebenfach, PO 2024", () => {
  const grund = ["Gesch_BA_GM_1", "Gesch_BA_GM_2", "Gesch_BA_GM_3", "Gesch_BA_GM_4"];

  it("passes the four Grundmodule and two of the three Aufbau-Teilmodule, and fails with one", () => {
    expect(planCheck(nf, [...grund, "Gesch_BA_AM_1N", "Gesch_BA_AM_2N"].map(planned), [], "standard").ok).toBe(true);
    expect(failing(planCheck(nf, [...grund, "Gesch_BA_AM_3N"].map(planned), [], "standard"))).toEqual([
      ["advanced", "under"],
    ]);
  });

  it("weights the Grundmodule 70 % by their CP and the Aufbaumodule 30 %, cut to two decimals", () => {
    const transcript = [
      passed("Gesch_BA_GM_1", 1.0),
      passed("Gesch_BA_GM_2", 2.0),
      passed("Gesch_BA_GM_3", 1.7),
      passed("Gesch_BA_GM_4", 2.3),
      passed("Gesch_BA_AM_1N", 1.3),
      passed("Gesch_BA_AM_2N", 2.0),
    ];
    // Grundmodule (6 · 1,0 + 12 · 2,0 + 12 · 1,7 + 12 · 2,3) / 42 = 78 / 42; 0,7 · 78 / 42 + 0,3 · 1,65 = 1,3 + 0,495 = 1,795 → 1,79.
    expect(overallGrade(nf, transcript, "standard").grade).toBe(1.79);
  });
});

describe("degrees with Geschichte", () => {
  it("B.A. Geschichtswissenschaft with Nebenfach BWL: Hauptfach 99 : Nebenfach 60, cut to one decimal", () => {
    const degree = catalogOf({
      programme: "hf-geschichtswissenschaft-po2024",
      parts: ["hf-geschichtswissenschaft-po2024", "nf-bwl-po2023"],
    });
    expect(degree.id).toBe("krpo2021:hf-geschichtswissenschaft-po2024+nf-bwl-po2023");
    const states = [
      passed("Gesch_BA_GM_1", 1.0),
      passed("Gesch_BA_GM_2", 2.0),
      passed("Gesch_BA_GM_3", 2.3),
      passed("Gesch_BA_GM_4", 1.7),
      passed("Gesch_BA_AM_1", 1.3),
      passed("Gesch_BA_AM_3", 2.0),
      passed("Gesch_BA_PM", 1.3),
      passed("B110", 2.0),
      passed("S100", 1.0),
    ];
    const grade = overallGrade(degree, states, degree.undecidedTrack);
    // Hauptfach 1,62 (as above); Nebenfach (6 · 2,0 + 6 · 1,0) / 12 = 1,5; (99 · 1,62 + 60 · 1,5) / 159 = 1,574… → 1,5.
    expect(grade.parts?.map((p) => [p.part, p.mean])).toEqual([
      [0, 1.62],
      [1, 1.5],
    ]);
    expect(grade.grade).toBe(1.5);
  });

  it("B.Ed. Geschichte with Wirtschaftswissenschaft, thesis in Geschichte: 43 : 43 : 5, scaled while a part has no grades", () => {
    const degree = catalogOf({
      programme: "bed-geschichte-po2015",
      parts: ["bed-geschichte-po2015", "bed-wiwi-po2015"],
    });
    const states = [
      passed("Gesch_BE_GM_2", 2.0),
      passed("Gesch_BE_GM_3", 1.7),
      passed("Gesch_BE_GM_4", 2.3),
      passed("Gesch_BE_GM_5", 1.3),
      passed("Gesch_BE_AM_H1", 1.0),
      passed("Gesch_BE_AM_H3", 2.7),
      passed("Gesch_BE_PM", 1.3),
      passed("L100", 2.0),
      passed("L101", 1.0),
    ];
    const grade = overallGrade(degree, states, "withThesis+withoutThesis");
    // Geschichte 1,8375 → 1,8; Wirtschaftswissenschaft (9 · 2,0 + 9 · 1,0) / 18 = 1,5; thesis 1,3. The Bildungswissenschaften have
    // no grades, so the weights scale to 0,91: (0,43 · 1,8 + 0,43 · 1,5 + 0,05 · 1,3) / 0,91 = 1,630… → 1,6.
    expect(grade.parts?.filter((p) => p.mean !== null).map((p) => [p.part, p.mean])).toEqual([
      [0, 1.8],
      [1, 1.5],
      ["thesis", 1.3],
    ]);
    expect(grade.grade).toBe(1.6);
  });
});
