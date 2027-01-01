/**
 * The Geographisches Institut's M.Sc. Physische Geographie, M.A. Humangeographie – Global Studies and Nebenfach Geographie (PO 2021)
 * with invented students: a complete plan passes, a typical mistake fails, the Gesamtnote worked out by hand, the last semester,
 * withdrawal and retake, and the Nebenfach next to every Hauptfach of the two-subject Bachelor.
 */
import { describe, expect, it } from "vitest";
import humanJson from "../../../data/catalogs/ma-humangeographie-global-studies-po2021.json";
import minorJson from "../../../data/catalogs/nf-geographie-po2021.json";
import physicalJson from "../../../data/catalogs/msc-physische-geographie-po2021.json";
import { catalogOf, partOptions } from "../catalog/degree";
import { KRPO_2021 } from "../catalog/frames/krpo2021";
import type { ModuleState } from "../plan/status";
import { retakeDeadline, withdrawalDeadline } from "../regulations/examDates";
import { partProcedures } from "../regulations/partRules";
import { examProcedureOf, studyRulesOf } from "../regulations/registry";
import { catalogIssues } from "./check";
import type { OwnCourse } from "./ects";
import { overallGrade } from "./grade";
import { planCheck } from "./plan";
import type { ProgrammeCatalog } from "./types";

const human = humanJson as unknown as ProgrammeCatalog;
const physical = physicalJson as unknown as ProgrammeCatalog;
const minor = minorJson as unknown as ProgrammeCatalog;

const planned = (code: string): ModuleState => ({ code, status: "planned" });
const passed = (code: string, grade?: number): ModuleState => ({
  code,
  status: "passed",
  ...(grade !== undefined ? { grade } : {}),
});
const context = (ects: number, grade?: number): OwnCourse => ({
  id: `kontext-${ects}`,
  title: "Kontextstudium",
  ects,
  passed: true,
  block: "context",
  ...(grade !== undefined ? { grade } : {}),
});
const wrong = (result: ReturnType<typeof planCheck>) => [
  ...result.blocks.filter((b) => b.state !== "ok").map((b) => `${b.block} ${b.state}`),
  ...result.sums.filter((s) => !s.ok).map((s) => `${s.blocks.join("+")} ${s.ects} of ${s.min}`),
];

describe("M.A. Humangeographie – Global Studies, PO 2021", () => {
  const core = ["GEO 71", "GEO 72", "GEO 81", "GEO 82", "GEO 73", "GEO 99"];
  const taught = [...core, "GEO 91", "GEO 92", "GEO 93"].map(planned);

  it("passes by coursework and by research, with the Große Exkursion or 21 CP of Kontextstudium", () => {
    expect(wrong(planCheck(human, taught, [context(21)], "courseWork"))).toEqual([]);
    expect(wrong(planCheck(human, [...taught, planned("GEO 83")], [context(9)], "courseWork"))).toEqual([]);
    expect(wrong(planCheck(human, [...core, "GEO 94"].map(planned), [context(21)], "research"))).toEqual([]);
  });

  it("fails with only 9 CP of Kontextstudium and no Große Exkursion, and with both in full", () => {
    expect(wrong(planCheck(human, taught, [context(9)], "courseWork"))).toEqual(["fieldTrip+context 9 of 21"]);
    const research = [...core, "GEO 94", "GEO 83"].map(planned);
    expect(wrong(planCheck(human, research, [context(21)], "research"))).toEqual(["fieldTrip+context 33 of 21"]);
  });

  it("averages all graded modules by CP; GEO 93 has no grade (BT § 11)", () => {
    const states = [
      ...["GEO 71", "GEO 72", "GEO 81", "GEO 82"].map((code) => passed(code, 2.0)),
      passed("GEO 73", 1.0),
      passed("GEO 91", 1.3),
      passed("GEO 92", 1.3),
      passed("GEO 93"),
      passed("GEO 99", 2.3),
    ];
    // (33 · 2,0 + 6 · 1,0 + 21 · 1,7 + 18 · 1,3 + 30 · 2,3) / 108 = 200,1 / 108 = 1,852, cut to 1,85.
    const grade = overallGrade(human, states, "courseWork", [context(21, 1.7)]);
    expect(grade.grade).toBe(1.85);
    expect(grade.missing).toEqual([]);
  });
});

describe("M.Sc. Physische Geographie, PO 2021", () => {
  const compulsory = ["GEO 75", "GEO 76", "GEO 85", "GEO 86", "GEO 87"];
  const electives = ["GEO 77", "GEO 78", "GEO 88", "M 301"];

  it("passes with 24 CP of electives and 18 CP of Kontextstudium, and fails with a fifth elective", () => {
    const plan = [...compulsory, "GEO 95", "GEO 96", "GEO 98", ...electives].map(planned);
    expect(wrong(planCheck(physical, plan, [context(18)], "standard"))).toEqual([]);
    expect(wrong(planCheck(physical, [...plan, planned("GEO 97")], [context(12)], "standard"))).toEqual([
      "elective over",
      "context under",
    ]);
  });

  it("averages all graded modules by CP; GEO 95 and GEO 96 have no grade (BT § 11)", () => {
    const states = [
      ...compulsory.map((code) => passed(code, 2.0)),
      passed("GEO 95"),
      passed("GEO 96"),
      ...electives.map((code) => passed(code, 1.7)),
      passed("GEO 98", 1.3),
    ];
    // (30 · 2,0 + 24 · 1,7 + 18 · 1,0 + 30 · 1,3) / 102 = 157,8 / 102 = 1,547, cut to 1,54.
    const grade = overallGrade(physical, states, "standard", [context(18, 1.0)]);
    expect(grade.grade).toBe(1.54);
    expect(grade.missing).toEqual([]);
  });
});

describe("Nebenfach Geographie, PO 2021", () => {
  const all = minor.modules.map((m) => m.code);

  it("passes with its ten modules, 60 CP, and misses one marked as a Zusatzleistung", () => {
    expect(wrong(planCheck(minor, all.map(planned), [], "standard"))).toEqual([]);
    const additional = all.map((code, index) => ({ ...planned(code), ...(index === 0 ? { additional: true } : {}) }));
    expect(wrong(planCheck(minor, additional, [], "standard"))).toEqual(["compulsory under"]);
  });

  it("composes with every Hauptfach of the two-subject Bachelor, its modules and its rule under the KRPO kept", () => {
    const major = KRPO_2021.slots.roles.find((slot) => slot.role === "major");
    const majors = major ? partOptions(KRPO_2021, major, [minor.id]) : [];
    expect(majors.length).toBeGreaterThan(0);
    for (const { id } of majors) {
      const degree = catalogOf({ programme: id, parts: [id, minor.id] });
      expect(catalogIssues(degree), id).toEqual([]);
      expect(
        all.filter((code) => !degree.modules.some((m) => m.code === code)),
        id,
      ).toEqual([]);
      expect(partProcedures(degree).at(-1)?.procedure?.id, id).toBe("krpo2021-uni");
    }
  });

  it("counts its Fachnote with 60 CP in the Bachelorgesamtnote", () => {
    const states = all.map((code, index) => passed(code, index < 5 ? 2.0 : 1.3));
    // Ten modules of 6 CP, five at 2,0 and five at 1,3: 1,65.
    expect(overallGrade(minor, states, "standard").grade).toBe(1.65);
    const hf = "hf-english-and-american-studies-po2022";
    const degree = catalogOf({ programme: hf, parts: [hf, minor.id] });
    // The Hauptfach's 99 CP at 2,0: (99 · 2,0 + 60 · 1,65) / 159 = 297 / 159 = 1,867, cut to 1,8.
    const grade = overallGrade(degree, [...states, passed("EAS_BA_06", 2.0)], degree.undecidedTrack);
    expect(grade.parts?.map((p) => p.mean)).toEqual([2.0, 1.65]);
    expect(grade.grade).toBe(1.8);
  });
});

describe("the Geographie Masters' and the Nebenfach's deadlines", () => {
  it("end both Masters after the 8th semester (BT § 10); the Nebenfach's ordinance sets no last semester", () => {
    for (const catalog of [human, physical]) {
      expect(studyRulesOf(catalog.id)?.allExamsBy?.studySemester, catalog.id).toBe(8);
      for (const rules of Object.values(catalog.rules)) expect(rules.maxStudySemesters, catalog.id).toBe(8);
    }
    expect(studyRulesOf(minor.id)?.allExamsBy).toBeNull();
  });

  it("names no day to choose the Vertiefung by: the handbook says only during the 2nd and 3rd semester (S. 4)", () => {
    expect(human.trackChoiceStudySemester).toBeUndefined();
    expect(studyRulesOf(human.id)?.trackChoice).toBeNull();
  });

  it("let a student withdraw one working day before a Klausur, six before an oral exam, over Easter too", () => {
    for (const [catalog, part] of [
      [human, "mrpo2021-uni"],
      [physical, "mrpo2021-uni"],
      [minor, "krpo2021-uni"],
    ] as const) {
      const procedure = examProcedureOf(catalog.id);
      if (!procedure) throw new Error(`${catalog.id} has no general part`);
      expect(procedure.id, catalog.id).toBe(part);
      // Monday 8 February 2027: the Friday before, and the Friday of the week before that.
      expect(withdrawalDeadline(procedure, "2027-02-08", "written"), catalog.id).toBe("2027-02-05");
      expect(withdrawalDeadline(procedure, "2027-02-08", "oral"), catalog.id).toBe("2027-01-29");
      // Tuesday 30 March 2027, after Good Friday and Easter Monday: Maundy Thursday, and the Thursday a week earlier.
      expect(withdrawalDeadline(procedure, "2027-03-30", "written"), catalog.id).toBe("2027-03-25");
      expect(withdrawalDeadline(procedure, "2027-03-30", "oral"), catalog.id).toBe("2027-03-18");
      expect(retakeDeadline(procedure, "WS 2026/27"), catalog.id).toBe("WS 2027/28");
    }
  });
});
