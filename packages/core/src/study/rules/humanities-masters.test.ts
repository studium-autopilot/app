/**
 * The humanities' Masters and both B.A. Interdisciplinary American Studies with invented students: a complete plan passes on every
 * track, a typical mistake fails, a transcript gives the Gesamtnote worked out by hand from each programme's ordinance, and the
 * days that could harm a student (the last semester, withdrawal, retakes) come from its general part.
 */
import { describe, expect, it } from "vitest";
import { bundledCatalog } from "../catalog/registry";
import { defaultPo, familyOf } from "../catalog/poChoice";
import type { ModuleState } from "../plan/status";
import { retakeDeadline, withdrawalDeadline } from "../regulations/examDates";
import { examProcedureOf, studyRulesOf } from "../regulations/registry";
import type { SemesterName } from "../semester/semesterName";
import { calendar, profile } from "../testFixtures";
import { areaCheck } from "./areas";
import { ectsSummary, type OwnCourse } from "./ects";
import { overallGrade } from "./grade";
import { planCheck } from "./plan";
import type { TrackRules } from "./types";

const IAS = "ba-interdisciplinary-american-studies-po2022";
const IAS_ABROAD = "ba-interdisciplinary-american-studies-with-integrated-year-abroad-po2022";
const own = (block: string, ects: number): OwnCourse => ({ id: block, title: block, ects, passed: true, block });
const KEY_SKILLS = own("keySkills", 21);

/** Every programme and track with the modules a student chooses; the fixed blocks' modules are added. */
const PLANS: readonly (readonly [id: string, track: string, chosen: readonly string[], courses?: OwnCourse[]])[] = [
  [IAS, "standard", [], [KEY_SKILLS]],
  [IAS_ABROAD, "standard", [], [KEY_SKILLS, own("yearAbroad", 60)]],
  ["ma-american-studies-po2021", "standard", []],
  ["ma-english-linguistics-po2021", "standard", []],
  ["ma-geschichtswissenschaft-po2024", "standard", ["MA-LPGW1", "MA-BPGW"]],
  ["ma-geschichtswissenschaft-po2024", "dh", ["MA-SW1", "MA-SW2"]],
  ["ma-geschichtswissenschaft-po2024", "musa", ["MA-LPGW1"]],
  ["ma-geschichtswissenschaft-po2018", "standard", ["MA-SW1", "MA-SW2", "MA-MuSa-01", "MA-MuSa-02", "MA-MuSa-03"]],
  ...["ma-philosophie-po2026", "ma-philosophie-po2021"].map(
    (id) => [id, "standard", ["01-A", "01-B", "02-A", "03-A", "04-C", "05-A"].map((c) => `PHIL-MA_${c}`)] as const,
  ),
  ...["po2026", "po2023", "po2019"].flatMap((po) =>
    ["theorie", "kultur", "praxis"].map((track) => [`ma-allgemeine-rhetorik-${po}`, track, []] as const),
  ),
  ["ma-internationale-literaturen-po2022", "standard", []],
  ["ma-germanistische-linguistik-po2022", "standard", []],
  ["ma-germanistische-linguistik-po2022", "dh", []],
  ["ma-allgemeine-sprachwissenschaft-po2013", "standard", ["ASW-MA-01", "ASW-MA-07", "ASW-MA-09", "ASW-MA-11"]],
];
const IDS = [...new Set(PLANS.map(([id]) => id))];

const trackRules = (id: string, track: string) => bundledCatalog(id).rules[track] as TrackRules;
const fixed = (id: string, track: string) =>
  trackRules(id, track).blocks.flatMap((b) => (b.pool.kind === "modules" ? b.pool.codes : []));
const check = (id: string, track: string, chosen: readonly string[], courses: readonly OwnCourse[] = []) => {
  const catalog = bundledCatalog(id);
  const states = [...fixed(id, track), ...chosen].map((code): ModuleState => ({ code, status: "planned" }));
  return [
    ...planCheck(catalog, states, courses, track)
      .blocks.filter((b) => b.state !== "ok")
      .map((b) => `${b.block} ${b.state}`),
    ...(areaCheck(catalog, states, track)?.ok === false ? ["areas"] : []),
  ];
};
/** The Gesamtnote of a transcript, `grades` by module code. */
const gradeOf = (id: string, track: string, grades: Record<string, number>) =>
  overallGrade(
    bundledCatalog(id),
    Object.entries(grades).map(([code, grade]): ModuleState => ({ code, status: "passed", grade })),
    track,
  ).grade;

describe("a complete plan of the humanities programmes", () => {
  for (const [id, track, chosen, courses = []] of PLANS)
    it(`passes: ${id}, ${track}`, () => {
      expect(check(id, track, chosen, courses)).toEqual([]);
      const ects = [...fixed(id, track), ...chosen].reduce(
        (total, code) => total + (bundledCatalog(id).modules.find((m) => m.code === code)?.ects ?? 0),
        courses.reduce((total, c) => total + c.ects, 0),
      );
      expect(ects).toBe(trackRules(id, track).totalEcts);
    });

  it("covers every track of every one of them", () => {
    expect(IDS).toHaveLength(14);
    for (const id of IDS)
      expect(PLANS.filter((p) => p[0] === id).map((p) => p[1])).toEqual(Object.keys(bundledCatalog(id).rules));
  });

  it("asks in its blocks for the whole degree", () => {
    for (const id of IDS)
      for (const rules of Object.values(bundledCatalog(id).rules))
        expect(
          rules.blocks.reduce((total, b) => total + b.ects.min, 0),
          id,
        ).toBe(rules.totalEcts);
  });

  it("grades every module but those the handbooks leave ungraded", () => {
    const ungraded = IDS.flatMap((id) => bundledCatalog(id).modules.flatMap((m) => (m.graded ? [] : [m.code])));
    expect(ungraded).toEqual([
      ...["AMS-MA 06", "AMS-MA 07", "AMS-MA 08", "ELI-MA-05", "ELI-MA-07", "ELI-MA-08"],
      ...["RHT_MA-04", "RHT_MA-4", "RHT_MA-4", "IL_MA_05", "IL_MA_07", "IL_MA_08"],
      ...["GLI-MA-03", "GLI-MA-06", "GLI-MA-08"],
    ]);
  });

  it("plans a module only in a term it is offered in, and first where its handbook's plan has it", () => {
    const wrong = [...IDS, "nf-computerlinguistik-po2013"].flatMap((id) => {
      const catalog = bundledCatalog(id);
      const planned = Object.values(catalog.rules).flatMap((rules) =>
        rules.modelPlan.flatMap((e) => (e.kind === "module" ? [{ code: e.code, semester: e.studySemester }] : [])),
      );
      return catalog.modules.flatMap(({ code, offered, recommendedSemester }) => {
        const first = Math.min(...planned.filter((p) => p.code === code).map((p) => p.semester), Infinity);
        const fits = offered.includes(recommendedSemester % 2 === 1 ? "winter" : "summer");
        return fits && (first === Infinity || first === recommendedSemester) ? [] : [`${id} ${code}`];
      });
    });
    expect(wrong).toEqual([]);
  });
});

describe("a typical mistake fails", () => {
  it("in B.A. Interdisciplinary American Studies: the überfachliche Kompetenzen or half the year abroad missing", () => {
    expect(check(IAS, "standard", [])).toEqual(["keySkills under"]);
    expect(check(IAS_ABROAD, "standard", [], [KEY_SKILLS, own("yearAbroad", 30)])).toEqual(["yearAbroad under"]);
  });

  it("in M.A. Geschichtswissenschaft: one Schwerpunktmodul instead of two, two Profillinien at once", () => {
    const id = "ma-geschichtswissenschaft-po2024";
    expect(check(id, "standard", ["MA-SW1", "MA-BPGW"])).toEqual(["focus under"]);
    expect(check(id, "standard", ["MA-LPGW1", "MA-BPGW", "MA-AKGW"])).toEqual(["profile over"]);
    // PO 2018: 9 CP of Digital Humanities and 21 of Museum are 30, but no Profillinie.
    const mixed = ["MA-LPGW1", "MA-DiHu-01", "MA-MuSa-02", "MA-MuSa-03"];
    expect(check("ma-geschichtswissenschaft-po2018", "standard", mixed)).toContain("areas");
  });

  it("in M.A. Philosophie: five of the six Wahlpflichtmodule", () => {
    const five = ["01-A", "01-B", "02-A", "03-A", "05-A"].map((c) => `PHIL-MA_${c}`);
    expect(check("ma-philosophie-po2026", "standard", five)).toEqual(["electives under"]);
  });

  it("in M.A. Allgemeine Sprachwissenschaft: both first modules, or two apprenticeships of the three", () => {
    const id = "ma-allgemeine-sprachwissenschaft-po2013";
    const three = ["ASW-MA-07", "ASW-MA-09", "ASW-MA-11"];
    expect(check(id, "standard", ["ASW-MA-01", "ASW-MA-05", ...three])).toEqual(["basics over"]);
    expect(check(id, "standard", ["ASW-MA-05", ...three.slice(1)])).toEqual(["apprenticeships under"]);
  });
});

describe("the Gesamtnote, cut to two decimals", () => {
  it("of B.A. Interdisciplinary American Studies leaves the Basic Modules out (BT § 12), with or without the year abroad", () => {
    const grades = {
      IAS_BA_01: 4.0,
      IAS_BA_02: 4.0,
      IAS_BA_06: 1.7,
      IAS_BA_07: 2.3,
      IAS_BA_08: 2.0,
      IAS_BA_09: 1.0,
      IAS_BA_10: 1.3,
      IAS_BA_11: 2.3,
      IAS_BA_12: 3.0,
      IAS_BA_13: 1.7,
      IAS_BA_14: 2.0,
      IAS_BA_15: 1.3,
    };
    // 0,2 · 1,3 + 0,3 · 1,75 + 0,2 · 2,0 + 0,15 · 1,8 + 0,1 · 1,7 + 0,05 · 3,0 = 1,775.
    expect(gradeOf(IAS, "standard", grades)).toBe(1.77);
    expect(gradeOf(IAS_ABROAD, "standard", grades)).toBe(1.77);
  });

  it("of M.A. American Studies and English Linguistics is half the final module, half the four core modules", () => {
    const ams = { "AMS-MA 01": 4.0, "AMS-MA 02": 1.3, "AMS-MA 03": 1.7, "AMS-MA 04": 2.0, "AMS-MA 05": 2.3 };
    // 0,5 · 1,0 + 0,5 · (1,3 + 1,7 + 2,0 + 2,3) / 4 = 0,5 + 0,9125 = 1,4125.
    expect(gradeOf("ma-american-studies-po2021", "standard", { ...ams, "AMS-MA 09": 1.0 })).toBe(1.41);
    const eli = { "ELI-MA-01": 1.3, "ELI-MA-02": 1.7, "ELI-MA-03": 2.0, "ELI-MA-04": 2.3, "ELI-MA-06": 4.0 };
    expect(gradeOf("ma-english-linguistics-po2021", "standard", { ...eli, "ELI-MA-09": 1.0 })).toBe(1.41);
  });

  it("of M.A. Geschichtswissenschaft weighs the thesis 40 % and a Profillinie 20 %", () => {
    const epoch = { "MA-EGW1": 2.0, "MA-EGW2": 1.3, "MA-LPGW1": 1.7 };
    const dh = { ...epoch, "MA-DiHu-01": 1.0, "MA-DiHu-02": 2.0, "MA-DiHu-03": 1.7, "MA-ABGW": 1.3 };
    // 0,4 · 1,3 + 0,06 · 1,0 + 0,06 · 2,0 + 0,08 · 1,7 + 0,4 · (15 · 2,0 + 15 · 1,3 + 30 · 1,7) / 60 = 0,52 + 0,316 + 0,67.
    expect(gradeOf("ma-geschichtswissenschaft-po2024", "dh", dh)).toBe(1.5);
    const musa = { ...epoch, "MA-MuSa-01": 1.0, "MA-MuSa-02": 2.0, "MA-MuSa-03": 1.7, "MA-ABGW": 1.3 };
    // 0,52 + 0,2 · (9 · 1,0 + 12 · 2,0 + 9 · 1,7) / 30 + 0,67 = 0,52 + 0,322 + 0,67 = 1,512.
    expect(gradeOf("ma-geschichtswissenschaft-po2024", "musa", musa)).toBe(1.51);
    const old = { "MA-EGW1": 2.0, "MA-EGW2": 2.3, "MA-SW1": 1.3, "MA-SW2": 1.7, "MA-AKGW": 1.0, "MA-ABGW": 1.7 };
    // PO 2018: 0,4 · 1,7 + 0,6 · (15 · (2,0 + 2,3 + 1,3 + 1,7) + 30 · 1,0) / 90 = 0,68 + 0,6 · 1,55 = 1,61.
    expect(gradeOf("ma-geschichtswissenschaft-po2018", "standard", old)).toBe(1.61);
  });

  it("of M.A. Philosophie weighs the Abschlussmodul 30 %", () => {
    const electives = [1.3, 1.7, 2.0, 2.3, 2.7, 1.0].map((g, i) => [`PHIL-MA_0${(i % 5) + 1}-${"AB"[i % 2]}`, g]);
    // 0,3 · 1,0 + 0,7 · 11,0 / 6 = 0,3 + 1,2833… = 1,5833….
    for (const id of ["ma-philosophie-po2026", "ma-philosophie-po2021"])
      expect(gradeOf(id, "standard", { ...Object.fromEntries(electives), "PHIL-MA_06": 1.0 }), id).toBe(1.58);
  });

  it("of M.A. Allgemeine Rhetorik: 60 % Prüfungsmodul, three Schwerpunktmodule 20 %, the Profilbereich 20 %, in every PO and Profil", () => {
    const profiles = [
      ["theorie", 5],
      ["kultur", 8],
      ["praxis", 11],
    ] as const;
    for (const po of ["po2026", "po2023", "po2019"])
      for (const [track, first] of profiles) {
        const code = (n: number) => `RHT_MA-${po === "po2026" ? String(n).padStart(2, "0") : n}`;
        const grades = (list: readonly number[]) =>
          Object.fromEntries([1, 2, 3, first, first + 1, first + 2, 14].map((n, i) => [code(n), list[i] as number]));
        const id = `ma-allgemeine-rhetorik-${po}`;
        // 0,6 · 1,3 + 0,2 · (2,0 + 1,7 + 2,3) / 3 + 0,2 · (1,0 + 1,3 + 2,0) / 3 = 0,78 + 0,4 + 0,2866… = 1,4666….
        expect(gradeOf(id, track, grades([2.0, 1.7, 2.3, 1.0, 1.3, 2.0, 1.3])), id).toBe(1.46);
        // A third kept in full: equal grades stay what they are instead of being cut to 1,99.
        expect(gradeOf(id, track, grades([2, 2, 2, 2, 2, 2, 2])), id).toBe(2);
      }
  });

  it("of M.A. Internationale Literaturen weighs the Abschlussmodul only 25 %", () => {
    const core = { IL_MA_01: 1.3, IL_MA_02: 1.7, IL_MA_03: 2.0, IL_MA_04: 2.3, IL_MA_06: 1.7 };
    // 0,25 · 1,0 + 0,75 · 9,0 / 5 = 0,25 + 1,35.
    expect(gradeOf("ma-internationale-literaturen-po2022", "standard", { ...core, IL_MA_09: 1.0 })).toBe(1.6);
  });

  it("of M.A. Germanistische Linguistik: the three Digital Humanities modules take the Vertiefungsmodul's 10 %", () => {
    const id = "ma-germanistische-linguistik-po2022";
    const shared = { "GLI-MA-01": 2.0, "GLI-MA-02": 4.0, "GLI-MA-05": 1.3, "GLI-MA-07": 1.0, "GLI-MA-09": 1.7 };
    // 0,6 · 1,7 + 0,1 · (2,0 + 1,3 + 1,0 + 2,3) = 1,02 + 0,66.
    expect(gradeOf(id, "standard", { ...shared, "GLI-MA-04": 2.3 })).toBe(1.68);
    // 1,02 + 0,43 + 0,03 · 1,7 + 0,03 · 2,3 + 0,04 · 1,0 = 1,61.
    expect(gradeOf(id, "dh", { ...shared, "MA-DiHu-01": 1.7, "MA-DiHu-02": 2.3, "MA-DiHu-03": 1.0 })).toBe(1.61);
  });

  it("of M.A. Allgemeine Sprachwissenschaft weighs the Prüfungsmodul 40 %", () => {
    const codes = ["01", "02", "03", "04", "06", "07", "09", "11"];
    const grades = [2.0, 1.3, 1.7, 2.0, 1.0, 2.3, 2.0, 1.7];
    const modules = Object.fromEntries(codes.map((c, i) => [`ASW-MA-${c}`, grades[i] as number]));
    // 0,4 · 1,3 + 0,6 · 14,0 / 8 = 0,52 + 1,05.
    const id = "ma-allgemeine-sprachwissenschaft-po2013";
    expect(gradeOf(id, "standard", { ...modules, "ASW-MA-13": 1.3 })).toBe(1.57);
  });
});

describe("the humanities programmes' deadlines", () => {
  it("end only Interdisciplinary American Studies: after the 12th semester, the 16th with the year abroad", () => {
    for (const id of IDS) {
      const last = id === IAS ? 12 : id === IAS_ABROAD ? 16 : null;
      expect(studyRulesOf(id)?.allExamsBy?.studySemester ?? null, id).toBe(last);
      for (const rules of Object.values(bundledCatalog(id).rules)) expect(rules.maxStudySemesters, id).toBe(last);
    }
  });

  it("ask Interdisciplinary American Studies for its first three Basic Modules by the end of the 3rd semester", () => {
    const orientation = (codes: readonly string[]) =>
      ectsSummary(
        {
          catalog: bundledCatalog(IAS),
          calendar,
          profile: profile({ track: "standard" }),
          modules: codes.map((code): ModuleState => ({ code, status: "passed", grade: 2.0 })),
          courses: [],
        },
        "2027-03-01",
      ).orientation;
    const basics = ["IAS_BA_01", "IAS_BA_02", "IAS_BA_03"];
    expect(orientation(basics)).toMatchObject({ kind: "moduleDeadline", ects: 33, met: true });
    expect(orientation(basics.slice(1))).toMatchObject({ required: 33, met: false, deadline: "2028-03-31" });
  });

  it("give Geschichte's Profillinie the whole first semester, which has the compulsory advice (BT § 9), not its first day", () => {
    const choice = studyRulesOf("ma-geschichtswissenschaft-po2024")?.trackChoice;
    expect(choice).toMatchObject({ studySemester: 1, months: [3], day: 31 });
    // Nobody else names a day, so the app shows none, and no choice is ever "verpasst".
    for (const id of IDS.filter((one) => one !== "ma-geschichtswissenschaft-po2024")) {
      expect(studyRulesOf(id)?.trackChoice, id).toBeNull();
      expect(bundledCatalog(id).trackChoiceStudySemester, id).toBeUndefined();
    }
  });

  it("let a student withdraw as many working days before as the general part says, over a weekend and Easter", () => {
    const procedure = (id: string) => {
      const found = examProcedureOf(id);
      if (!found) throw new Error(`${id} has no general part`);
      return found;
    };
    const days = (id: string, exam: string) =>
      (["written", "oral"] as const).map((form) => withdrawalDeadline(procedure(id), exam, form));
    // The Rahmenordnungen of 2021: one working day before a written exam, six before an oral one.
    const framework = [IAS, IAS_ABROAD, ...IDS.filter((id) => /po202[1-6]$/.test(id) && id.startsWith("ma-"))];
    // The departments' own general parts: one and three.
    const departments = IDS.filter((id) => !framework.includes(id));
    expect(departments).toEqual([
      "ma-geschichtswissenschaft-po2018",
      "ma-allgemeine-rhetorik-po2019",
      "ma-allgemeine-sprachwissenschaft-po2013",
    ]);
    for (const id of framework) {
      // Monday 8 February 2027, and Tuesday 30 March 2027 after Good Friday and Easter Monday.
      expect(days(id, "2027-02-08"), id).toEqual(["2027-02-05", "2027-01-29"]);
      expect(days(id, "2027-03-30"), id).toEqual(["2027-03-25", "2027-03-18"]);
    }
    for (const id of departments) {
      expect(days(id, "2027-02-08"), id).toEqual(["2027-02-05", "2027-02-03"]);
      expect(days(id, "2027-03-30"), id).toEqual(["2027-03-25", "2027-03-23"]);
    }
  });

  it("give Rhetorik's new POs one semester for the first retake, the others two", () => {
    for (const id of IDS) {
      const procedure = examProcedureOf(id);
      if (!procedure) throw new Error(`${id} has no general part`);
      const early = /rhetorik-po202[36]$/.test(id);
      expect(retakeDeadline(procedure, "WS 2026/27"), id).toBe(early ? "SS 2027" : "WS 2027/28");
      expect(procedure.retake.maxAttempts, id).toBe(3);
    }
  });

  it("offer a new student the PO of the study start, and keep the older ones until their last day", () => {
    const until = (id: string) => studyRulesOf(id)?.po.until ?? null;
    expect(until("ma-geschichtswissenschaft-po2018")).toBe("2029-03-31");
    expect(until("ma-philosophie-po2021")).toBe("2030-03-31");
    expect(until("ma-allgemeine-rhetorik-po2023")).toBe("2030-09-30");
    expect(until("ma-allgemeine-rhetorik-po2019")).toBe("2028-03-31");
    const start = (id: string, semester: SemesterName) => {
      const family = familyOf(id);
      return family && defaultPo(family, semester, "2027-01-02");
    };
    const rhetoric = "ma-allgemeine-rhetorik-po2026";
    expect(start(rhetoric, "WS 2026/27")).toBe(rhetoric);
    expect(start(rhetoric, "SS 2026")).toBe("ma-allgemeine-rhetorik-po2023");
    expect(start(rhetoric, "WS 2022/23")).toBe("ma-allgemeine-rhetorik-po2019");
    expect(start("ma-philosophie-po2026", "SS 2026")).toBe("ma-philosophie-po2021");
    expect(start("ma-philosophie-po2026", "WS 2026/27")).toBe("ma-philosophie-po2026");
    expect(start("ma-geschichtswissenschaft-po2024", "SS 2024")).toBe("ma-geschichtswissenschaft-po2018");
    expect(start("ma-geschichtswissenschaft-po2024", "WS 2024/25")).toBe("ma-geschichtswissenschaft-po2024");
  });
});
