/**
 * Nebenfächer of the Kombinationsstudiengang B.A. from the Wirtschafts- und Sozialwissenschaftliche Fakultät's neighbours, with
 * invented students: Erziehungswissenschaft (PO 2026, both Profilbereiche), and Ethnologie/Social and Cultural Anthropology (PO 2020)
 * as Nebenfach and Hauptfach under the Fachbereich Asien- und Orientwissenschaften' general part, whose frame `aow2012` takes KRPO
 * Nebenfächer too. A complete plan passes, a typical mistake fails, the Fachgesamtnote and the composed Gesamtnote (Hauptfach five
 * times, Nebenfach three times, AT § 29 Abs. 2) are worked out by hand.
 */
import { describe, expect, it } from "vitest";
import hfEthJson from "../../../data/catalogs/hf-ethnologie-po2020.json";
import ezwJson from "../../../data/catalogs/nf-erziehungswissenschaft-po2026.json";
import nfEthJson from "../../../data/catalogs/nf-ethnologie-po2020.json";
import sawJson from "../../../data/catalogs/ba-soziale-arbeit-und-weiterbildung-po2026.json";
import { composedCatalog } from "../catalog/compose";
import { catalogOf } from "../catalog/degree";
import { KRPO_2021 } from "../catalog/frames/krpo2021";
import type { ModuleState } from "../plan/status";
import { examProcedureOf } from "../regulations/registry";
import { calendar, profile } from "../testFixtures";
import { catalogIssues } from "./check";
import { ectsSummary } from "./ects";
import { overallGrade } from "./grade";
import { planCheck } from "./plan";
import type { ProgrammeCatalog, TrackRules } from "./types";

const ezw = ezwJson as unknown as ProgrammeCatalog;
const saw = sawJson as unknown as ProgrammeCatalog;
const hfEth = hfEthJson as unknown as ProgrammeCatalog;
const nfEth = nfEthJson as unknown as ProgrammeCatalog;

const planned = (code: string): ModuleState => ({ code, status: "planned" });
const passed = (code: string, grade?: number): ModuleState => ({
  code,
  status: "passed",
  ...(grade !== undefined ? { grade } : {}),
});
const asAdditional = (states: readonly ModuleState[], code: string) =>
  states.map((s) => (s.code === code ? { ...s, additional: true } : s));
const failing = (check: ReturnType<typeof planCheck>) =>
  check.blocks.filter((b) => b.state !== "ok").map((b) => [b.block, b.state]);
const summary = (catalog: ProgrammeCatalog, modules: ModuleState[], track = "standard") =>
  ectsSummary({ catalog, calendar, profile: profile({ track }), modules, courses: [] }, "2027-03-01");
const eth = (...codes: string[]) => codes.map((code) => `ETH-${code}`);

describe("Nebenfach Erziehungswissenschaft, PO 2026", () => {
  const common = ["EWNF-1", "EWNF-2", "EWNF-3", "EWNF-4", "SAW-4", "EWNF-6", "SAW-14"];
  const socialWork = [...common, "EWNF-7a"].map(planned);
  const adultEducation = [...common, "EWNF-7b", "EWNF-8b"].map(planned);

  it("passes a complete plan in either Profilbereich", () => {
    expect(failing(planCheck(ezw, socialWork, [], "socialWork"))).toEqual([]);
    expect(planCheck(ezw, socialWork, [], "socialWork").ok).toBe(true);
    expect(failing(planCheck(ezw, adultEducation, [], "adultEducation"))).toEqual([]);
    expect(planCheck(ezw, adultEducation, [], "adultEducation").ok).toBe(true);
  });

  it("fails a plan that takes module 7a as a Zusatzleistung", () => {
    expect(failing(planCheck(ezw, asAdditional(socialWork, "EWNF-7a"), [], "socialWork"))).toEqual([
      ["profil", "under"],
    ]);
  });

  it("shares modules 5 and 9 with the B.A. Soziale Arbeit und Weiterbildung as one module each", () => {
    for (const code of ["SAW-4", "SAW-14"]) {
      const [mine, theirs] = [ezw, saw].map((c) => c.modules.find((m) => m.code === code));
      expect(mine && { title: mine.title, ects: mine.ects, graded: mine.graded }).toEqual(
        theirs && { title: theirs.title, ects: theirs.ects, graded: theirs.graded },
      );
    }
  });

  it("takes the CP-weighted mean of the graded modules of the chosen Profilbereich (BT § 9)", () => {
    const transcript = [
      passed("EWNF-1", 2.0),
      passed("EWNF-2", 1.7),
      passed("EWNF-3", 2.3),
      passed("EWNF-4"),
      passed("SAW-4", 1.3),
      passed("EWNF-6", 3.0),
      passed("SAW-14"),
      passed("EWNF-7a", 1.0),
      passed("EWNF-7b", 2.0),
      passed("EWNF-8b", 2.7),
    ];
    // Common: 6 · 2,0 + 6 · 1,7 + 9 · 2,3 + 6 · 1,3 + 6 · 3,0 = 68,7 over 33 CP; modules 4 and 9 are ungraded.
    // Sozialpädagogik: (68,7 + 12 · 1,0) / 45 = 80,7 / 45 = 1,7933…, cut to 1,79.
    expect(overallGrade(ezw, transcript, "socialWork").grade).toBe(1.79);
    // Erwachsenenbildung: (68,7 + 6 · 2,0 + 6 · 2,7) / 45 = 96,9 / 45 = 2,1533…, cut to 2,15.
    expect(overallGrade(ezw, transcript, "adultEducation").grade).toBe(2.15);
  });

  it("has no Orientierungsprüfung, a cap of 10 additional CP and the KRPO's exam rules", () => {
    expect(summary(ezw, [passed("EWNF-1", 2.0)], "socialWork")).toMatchObject({ orientation: null, additionalMax: 10 });
    expect(examProcedureOf("nf-erziehungswissenschaft-po2026")?.id).toBe("krpo2021-uni");
  });
});

/** Grades of an invented Hauptfach student: LES-1 and ANT-Gr (FS 1–2) and the ungraded modules stay out of the Fachnote. */
const hfEthTranscript = [
  ...eth("EIN", "METH-1", "KLA", "ANT-AKT", "QUALI", "KREA").map((code) => passed(code)),
  passed("ETH-LES-1", 1.0),
  passed("ETH-ANT-Gr-1", 1.0),
  passed("ETH-METH-2", 2.0),
  passed("ETH-ANT-Ver-2", 1.7),
  passed("ETH-Kritik", 2.3),
  passed("ETH-LES-2", 1.3),
  passed("ETH-VOR", 1.0),
  passed("ETH-MOBI", 2.0),
  passed("ETH-BA-A", 1.7),
];

describe("B.A. Ethnologie/Social and Cultural Anthropology Hauptfach, PO 2020", () => {
  const all = eth(
    "EIN",
    "LES-1",
    "METH-1",
    "KLA",
    "ANT-Gr-1",
    "METH-2",
    "ANT-AKT",
    "LES-2",
    "Kritik",
    "VOR",
    "MOBI",
    "ANT-Ver-2",
    "QUALI",
    "KREA",
    "BA-A",
  );

  it("passes a complete plan of 120 CP: 99 in the subject with the thesis, 21 in QUALI and KREA", () => {
    expect(failing(planCheck(hfEth, all.map(planned), [], "standard"))).toEqual([]);
    expect(planCheck(hfEth, all.map(planned), [], "standard").ok).toBe(true);
  });

  it("fails a plan that takes the Mobilitätssemester as a Zusatzleistung", () => {
    expect(failing(planCheck(hfEth, asAdditional(all.map(planned), "ETH-MOBI"), [], "standard"))).toEqual([
      ["pflicht", "under"],
    ]);
  });

  it("weights the thesis 30 % and the graded modules of FS 3 to 6 70 % by CP, cut to two decimals (BT § 12 Abs. 1, AT § 29)", () => {
    // 9 · 2,0 + 9 · 1,7 + 6 · 2,3 + 6 · 1,3 + 3 · 1,0 + 15 · 2,0 = 87,9; 87,9 / 48 = 1,8312…
    // 0,7 · 1,8312… + 0,3 · 1,7 = 1,2818… + 0,51 = 1,7918…, cut to 1,79.
    expect(overallGrade(hfEth, hfEthTranscript, "standard").grade).toBe(1.79);
  });

  it("has an Orientierungsprüfung of EIN, LES-1 and METH-1 by FS 3 and the AOW general part's exam rules", () => {
    expect(summary(hfEth, [passed("ETH-EIN"), passed("ETH-LES-1", 2.0)]).orientation).toMatchObject({
      ects: 12,
      required: 18,
      met: false,
    });
    expect(
      summary(
        hfEth,
        eth("EIN", "LES-1", "METH-1").map((code) => passed(code)),
      ).orientation,
    ).toMatchObject({ ects: 18, met: true });
    expect(examProcedureOf("hf-ethnologie-po2020")).toMatchObject({
      id: "aow-ba2012",
      withdrawal: { oralWorkingDays: 3 },
      retake: { withinSemesters: [2, 2] },
    });
  });
});

describe("Nebenfach Ethnologie/Social and Cultural Anthropology, PO 2020", () => {
  const all = eth("EIN", "LES-1", "KLA", "METH-1", "ANT-Gr-3", "ANT-Ver-5", "METH-2", "ANT-AKT", "LES-2a");

  it("passes a complete plan of 60 CP with one ANT-Gr and one ANT-Ver module", () => {
    expect(failing(planCheck(nfEth, all.map(planned), [], "standard"))).toEqual([]);
  });

  it("fails a plan with two Vertiefungen", () => {
    expect(failing(planCheck(nfEth, [...all, "ETH-ANT-Ver-1"].map(planned), [], "standard"))).toEqual([
      ["antVer", "over"],
    ]);
  });

  it("takes the CP-weighted mean of all graded modules, cut to two decimals (BT § 12 Abs. 2)", () => {
    const transcript = [
      ...eth("EIN", "KLA", "METH-1", "ANT-AKT").map((code) => passed(code)),
      passed("ETH-LES-1", 2.0),
      passed("ETH-ANT-Gr-3", 1.7),
      passed("ETH-METH-2", 2.3),
      passed("ETH-LES-2a", 1.0),
      passed("ETH-ANT-Ver-5", 2.7),
    ];
    // 6 · 2,0 + 9 · 1,7 + 9 · 2,3 + 3 · 1,0 + 9 · 2,7 = 75,3; 75,3 / 36 = 2,0916…, cut to 2,09.
    expect(overallGrade(nfEth, transcript, "standard").grade).toBe(2.09);
  });

  it("has an Orientierungsprüfung of EIN and LES-1 by FS 3", () => {
    expect(
      summary(
        nfEth,
        eth("EIN", "LES-1").map((code) => passed(code)),
      ).orientation,
    ).toMatchObject({ ects: 12, required: 12, met: true });
    expect(examProcedureOf("nf-ethnologie-po2020")?.id).toBe("aow-ba2012");
  });
});

describe("B.A. with Hauptfach Ethnologie and Nebenfach Erziehungswissenschaft (frame aow2012 with a KRPO Nebenfach)", () => {
  it("composes into 180 CP and weighs the Fachnoten five to three, cut to two decimals (AT § 29 Abs. 2)", () => {
    const degree = catalogOf({
      programme: "hf-ethnologie-po2020",
      parts: ["hf-ethnologie-po2020", "nf-erziehungswissenschaft-po2026"],
    });
    expect(degree.id).toBe("aow2012:hf-ethnologie-po2020+nf-erziehungswissenschaft-po2026");
    const rules = degree.rules.socialWork as TrackRules;
    expect(rules.totalEcts).toBe(180);
    expect(rules.grade.parts?.map((p) => p.weight)).toEqual([5, 3]);
    expect(catalogIssues(degree)).toEqual([]);
    const grade = overallGrade(
      degree,
      [...hfEthTranscript, passed("EWNF-1", 2.3), passed("EWNF-3", 1.3)],
      "socialWork",
    );
    // Hauptfach 1,79 as above; Nebenfach (6 · 2,3 + 9 · 1,3) / 15 = 1,70. (5 · 1,79 + 3 · 1,70) / 8 = 14,05 / 8 = 1,75625, cut to
    // 1,75 (one decimal would give 1,7; rounding 1,76).
    expect(grade.parts?.map((p) => p.mean)).toEqual([1.79, 1.7]);
    expect(grade.grade).toBe(1.75);
  });
});

/** An invented KRPO 2021 Hauptfach of 120 CP: 87 CP of subject modules, a 12-CP thesis and 21 CP of überfachliche Kompetenzen. */
const krpoHf: ProgrammeCatalog = {
  ...hfEth,
  id: "hf-erfunden-po2021",
  programme: "B.A. Erfunden",
  department: "erfunden",
  part: {
    frame: "krpo2021",
    role: "major",
    subject: "erfunden",
    name: "Erfunden",
    sources: [{ doc: "Erfunden", kind: "ordinance" }],
  },
  modules: [
    { ...hfEth.modules[0]!, code: "HF-A", title: "HF-A", titleEn: "HF-A", ects: 87, graded: true },
    { ...hfEth.modules[0]!, code: "HF-BA", title: "HF-BA", titleEn: "HF-BA", ects: 12, graded: true },
    { ...hfEth.modules[0]!, code: "HF-UK", title: "HF-UK", titleEn: "HF-UK", ects: 21, graded: false },
  ],
  tracks: [{ id: "standard", name: "Hauptfach" }],
  undecidedTrack: "standard",
  rules: {
    standard: {
      totalEcts: 120,
      regularStudySemesters: 6,
      maxStudySemesters: null,
      additionalMaxEcts: 0,
      blocks: [
        { id: "core", name: "Pflicht", ects: { min: 87, max: 87 }, pool: { kind: "modules", codes: ["HF-A"] } },
        {
          id: "keySkills",
          name: "Überfachliche berufsfeldorientierte Kompetenzen",
          ects: { min: 21, max: 21 },
          pool: { kind: "own", module: "HF-UK" },
        },
        { id: "abschluss", name: "Abschluss", ects: { min: 12, max: 12 }, pool: { kind: "modules", codes: ["HF-BA"] } },
      ],
      sums: [],
      grade: { groups: [{ blocks: ["core", "abschluss"], weight: 1 }] },
      thesis: "HF-BA",
      modelPlan: [
        { kind: "module", studySemester: 1, ects: 87, code: "HF-A" },
        { kind: "module", studySemester: 6, ects: 12, code: "HF-BA" },
        { kind: "block", studySemester: 1, ects: 21, blocks: ["keySkills"] },
      ],
    },
  },
  gaps: [],
  unchecked: [],
};

describe("B.A. with an invented KRPO Hauptfach and Nebenfach Ethnologie (frame krpo2021 with an aow2012 Nebenfach)", () => {
  const degree = composedCatalog(KRPO_2021, [krpoHf, nfEth], []);

  it("weighs the Fachnoten by CP, 99 : 60, and cuts the Gesamtnote to one decimal (KRPO § 35 Abs. 2)", () => {
    const rules = degree.rules.standard as TrackRules;
    expect(rules.totalEcts).toBe(180);
    expect(rules.grade.parts?.map((p) => p.weight)).toEqual([99, 60]);
    expect(catalogIssues(degree)).toEqual([]);
    const transcript = [passed("HF-A", 2.0), passed("HF-BA", 1.3), passed("ETH-LES-1", 1.7), passed("ETH-METH-2", 2.3)];
    const grade = overallGrade(degree, transcript, "standard");
    // Hauptfach (87 · 2,0 + 12 · 1,3) / 99 = 189,6 / 99 = 1,915… → 1,91; Nebenfach Ethnologie (6 · 1,7 + 9 · 2,3) / 15 = 2,06.
    // (99 · 1,91 + 60 · 2,06) / 159 = 312,69 / 159 = 1,966… → 1,9.
    expect(grade.parts?.map((p) => p.mean)).toEqual([1.91, 2.06]);
    expect(grade.grade).toBe(1.9);
  });
});

describe("English module titles", () => {
  // The Ethnologie handbook (Stand Januar 2022) and the Nebenfach Erziehungswissenschaft's BT print German titles only, so every
  // module's English title is its German one (wave 1's rule); the B.A.'s SAW-4 and SAW-14 keep that handbook's English titles.
  it("are the German titles where the handbook prints none", () => {
    const own = (c: ProgrammeCatalog) => c.modules.filter((m) => !m.code.startsWith("SAW-"));
    for (const catalog of [hfEth, nfEth, ezw]) {
      expect(
        own(catalog)
          .filter((m) => m.titleEn !== m.title)
          .map((m) => m.code),
        catalog.id,
      ).toEqual([]);
    }
  });
});
