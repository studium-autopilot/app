import {
  bundledCatalog,
  catalogOf,
  ectsSummary,
  gradeGroups,
  publishedCalendar,
  type GradeScale,
  type ModuleState,
  type ProgrammeCatalog,
  type StudyData,
  type TrackRules,
} from "@studium-autopilot/core";
import { describe, expect, it } from "vitest";
import { gradeParts } from "./gradeParts";
import { registerPatch } from "../dates/almaRegistration";
import { attemptChoices, byBlock, moduleItems, orientationSlots, statusPatch, timelineOf } from "./studyModel";

const studyOf = (catalog: ProgrammeCatalog, track: string, modules: ModuleState[] = []) =>
  ({ catalog, modules, courses: [], profile: { track } }) as unknown as StudyData;

describe("gradeParts in a degree made of parts", () => {
  const BED = "bed-wiwi-po2015";
  const bed = catalogOf({ programme: BED, parts: [BED] });
  const ects = (code: string) => bed.modules.find((m) => m.code === code)?.ects ?? 0;
  const graded: ModuleState[] = [{ code: "L100", status: "passed", grade: 2 }];

  it("gives each part's Fachnote by its name, and the thesis on its own where the frame weighs it so", () => {
    const parts = gradeParts(studyOf(bed, "withThesis", graded));
    expect(parts[0]).toMatchObject({ name: "Wirtschaftswissenschaft", mean: 2, graded: ects("L100") });
    expect(parts.at(-1)).toMatchObject({ name: "Abschlussarbeit", mean: null, graded: 0, total: ects("L302") });
    // The subject's Fachnote ends with what it has alone, whose grade groups leave the thesis to the frame too.
    const alone = gradeGroups(bundledCatalog(BED), graded, "withThesis").reduce(
      (total, group) => total + group.total,
      0,
    );
    expect(parts[0]?.total).toBe(alone);
    expect(parts.reduce((total, part) => total + part.weight, 0)).toBeCloseTo(1);
  });

  it("has no thesis row where the thesis is written in another subject", () => {
    expect(gradeParts(studyOf(bed, "withoutThesis", graded)).map((part) => part.name)).not.toContain("Abschlussarbeit");
  });
});

describe("gradeParts with a part in Punkten", () => {
  // No bundled degree has one yet, so the B.Ed.'s subject part is put on points here as `compose` marks a part on another scale
  // than the degree's: on its `Composition` part (with the modules it counts) and on its `GradePart`.
  const POINTS: GradeScale = {
    kind: "points",
    max: 18,
    passedFrom: 4,
    decimals: 2,
    toGrade: [
      { from: 14, grade: 1 },
      { from: 10.5, grade: 1.7 },
      { from: 4, grade: 4 },
      { from: 0, grade: 5 },
    ],
  };
  const BED = "bed-wiwi-po2015";
  const bed = catalogOf({ programme: BED, parts: [BED] });
  const rules = bed.rules.withThesis;
  const composition = bed.composition;
  if (!rules?.grade.parts || !composition) throw new Error("the B.Ed. is a degree made of parts");
  const onPoints: ProgrammeCatalog = {
    ...bed,
    composition: {
      ...composition,
      parts: composition.parts.map((part, index) =>
        index === 0 ? { ...part, scale: { grades: POINTS, modules: ["L100"] } } : part,
      ),
    },
    rules: {
      ...bed.rules,
      withThesis: {
        ...rules,
        grade: {
          ...rules.grade,
          parts: rules.grade.parts.map((part, index) => (index === 0 ? { ...part, scale: POINTS } : part)),
        },
      },
    },
  };

  it("gives the part's Fachnote on its own scale, never converted", () => {
    const [part] = gradeParts(studyOf(onPoints, "withThesis", [{ code: "L100", status: "passed", grade: 11 }]));
    expect(part).toMatchObject({ name: "Wirtschaftswissenschaft", mean: 11, scale: POINTS });
  });

  it("keeps the scale while the part has no grade", () => {
    const [part] = gradeParts(studyOf(onPoints, "withThesis"));
    expect(part).toMatchObject({ mean: null, scale: POINTS });
  });

  it("gives a part on the degree's scale no own scale", () => {
    expect(
      gradeParts(studyOf(bed, "withThesis", [{ code: "L100", status: "passed", grade: 2 }]))[0]?.scale,
    ).toBeUndefined();
  });
});

describe("gradeParts in a single programme", () => {
  const jura = bundledCatalog("nf-rechtswissenschaft-po2020");
  const passed = (code: string, grade: number): ModuleState => ({ code: `JURNF-${code}`, status: "passed", grade });

  it("leaves out a Wahlpflicht alternative not chosen, and shows it once a module of it is planned", () => {
    const names = (modules: ModuleState[]) => gradeParts(studyOf(jura, "civil", modules)).map((part) => part.name);
    const graded = [passed("A", 11), passed("Z1", 9)];
    expect(names(graded)).not.toContain("Wahlpflicht: großes Modul");
    expect(names([...graded, { code: "JURNF-Z3.1", status: "planned" }])).toContain("Wahlpflicht: großes Modul");
    expect(names([...graded, { code: "JURNF-Z3.1", status: "planned" }])).not.toContain("Wahlpflicht: kleines Modul");
  });
});

describe("gradeParts' decimals", () => {
  it("keeps a part's Fachnote at its own decimals where they differ from the Gesamtnote's", () => {
    // A KRPO Nebenfach cuts its Fachnote after two decimals (1,81), the KRPO Gesamtnote after one: the card showed "1,8".
    const BED = "bed-wiwi-po2015";
    const bed = catalogOf({ programme: BED, parts: [BED] });
    const rules = bed.rules.withThesis as TrackRules;
    const parts = (rules.grade.parts ?? []).map((part) => (part.part === 0 ? { ...part, decimals: 2 } : part));
    const twoPlaces = { ...bed, rules: { ...bed.rules, withThesis: { ...rules, grade: { ...rules.grade, parts } } } };
    const shown = gradeParts(studyOf(twoPlaces, "withThesis", [{ code: "L100", status: "passed", grade: 2 }]));
    expect(bed.grades.decimals).toBe(1);
    expect(shown[0]?.decimals).toBe(2);
    expect(shown.at(-1)?.decimals).toBe(1);
  });

  it("shows a single programme's groups at the Gesamtnote's decimals", () => {
    const ecoba = bundledCatalog("ecoba-po2023");
    for (const part of gradeParts(studyOf(ecoba, "economics"))) expect(part.decimals).toBe(ecoba.grades.decimals);
  });
});

/** The slots once these modules are passed. */
const slots = (study: ReturnType<typeof studyOf>, ...passed: string[]) => {
  const ects = study.catalog.modules.filter((m) => passed.includes(m.code)).reduce((sum, m) => sum + m.ects, 0);
  return orientationSlots(study, { passed, ects });
};

describe("orientationSlots", () => {
  const ecoba = bundledCatalog("ecoba-po2023");

  it("fills a part's own rule, not the track's", () => {
    const study = studyOf(ecoba, "economics");
    expect(orientationSlots(study, { passed: ["B110"], ects: 6 })).toEqual(["B110", null, null, null]);
    expect(
      orientationSlots(
        study,
        { passed: ["B110"], ects: 6 },
        { modules: ["B110", "S100"], requiredEcts: 12, deadlineStudySemester: 2 },
      ),
    ).toEqual(["B110", null]);
  });

  it("gives each module one slot where all are needed, so none stays empty once they are passed", () => {
    // 12, 9 and 9 ECTS: four slots of the smallest would fill only three.
    const study = studyOf(bundledCatalog("hf-politikwissenschaft-po2019"), "standard");
    expect(slots(study)).toEqual([null, null, null]);
    expect(slots(study, "APOL-M1")).toEqual(["APOL-M1", null, null]);
    expect(slots(study, "APOL-M1", "POL-M2", "POL-M3")).toEqual(["APOL-M1", "POL-M2", "POL-M3"]);
  });
});

describe("orientationSlots where one module of each group is needed", () => {
  it("gives each group one slot, filled by any of its modules and by one only", () => {
    // 12 and 9 ECTS: three slots of the smallest would leave one empty once both are passed.
    const study = studyOf(bundledCatalog("bsc-physik-po2013"), "standard");
    expect(slots(study)).toEqual([null, null]);
    expect(slots(study, "PGK1", "PGK2")).toEqual(["PGK1", null]);
    expect(slots(study, "MP2", "PGK2")).toEqual(["PGK2", "MP2"]);
  });

  it("does so for one fixed module and one of three (Geschichtswissenschaft 2012)", () => {
    const study = studyOf(bundledCatalog("hf-geschichtswissenschaft-po2012"), "standard");
    expect(slots(study, "Gesch_BA_GM_3")).toEqual([null, "Gesch_BA_GM_3"]);
  });
});

describe("attemptChoices", () => {
  // An invented degree of EcoBA (BRPO 2021, three attempts) and the B.A. Computerlinguistik (its AT 2014, two).
  const ecoba = bundledCatalog("ecoba-po2023");
  const cl = bundledCatalog("ba-computerlinguistik-po2014");
  const degree: ProgrammeCatalog = {
    ...ecoba,
    id: `krpo2021:${ecoba.id}+${cl.id}`,
    modules: [...ecoba.modules, ...cl.modules],
    composition: {
      frame: "krpo2021",
      parts: [
        { id: ecoba.id, role: "major", name: "Hauptfach", department: "test" },
        { id: cl.id, role: "minor", name: "Nebenfach", department: "test" },
      ],
      missing: [],
    },
  };

  it("offers the module's own part's attempts", () => {
    expect(attemptChoices(degree, "B110", undefined)).toEqual(["1", "2", "3"]);
    expect(attemptChoices(degree, "ISCL-BA-01", undefined)).toEqual(["1", "2"]);
    expect(attemptChoices(cl, "ISCL-BA-01", 1)).toEqual(["1", "2"]);
  });

  it("keeps an attempt stored beyond the limit, so the row still shows it", () => {
    expect(attemptChoices(degree, "ISCL-BA-01", 3)).toEqual(["1", "2", "3"]);
  });

  it("always offers one more where the rules set no limit", () => {
    const law = bundledCatalog("stex-rechtswissenschaft-po2019");
    expect(attemptChoices(law, "ÜA ZR", undefined)).toEqual(["1", "2", "3"]);
    expect(attemptChoices(law, "ÜA ZR", 3)).toEqual(["1", "2", "3", "4"]);
  });
});

describe("statusPatch", () => {
  const law = bundledCatalog("stex-rechtswissenschaft-po2019");
  const exam = law.modules.find((m) => m.code === "OP GL")!;
  const failed: ModuleState = { code: exam.code, status: "failed" };
  const chosen = (state: ModuleState | undefined, next: ModuleState["status"], justFailed = false) =>
    statusPatch(law, exam, state, next, justFailed);

  it("puts a failed module that is taken up again on its next attempt, as registering it on Prüfungen does", () => {
    expect(chosen(failed, "registered")).toEqual(registerPatch(failed, "main"));
    expect(chosen(failed, "registered", true)).toEqual({ status: "registered", attempt: 2 });
    for (const next of ["open", "planned", "running"] as const)
      expect(chosen(failed, next)).toEqual({ status: next, attempt: 2 });
    // The law faculty's rules set no number for every exam: the fourth attempt counts as the fourth.
    expect(chosen({ ...failed, attempt: 3 }, "registered")).toEqual({ status: "registered", attempt: 4 });
  });

  it("leaves the attempt alone for a result, a first try, and an undone tap on nicht bestanden", () => {
    expect(chosen(failed, "passed")).toEqual({ status: "passed" });
    expect(chosen(failed, "recognised")).toEqual({ status: "recognised" });
    expect(chosen(undefined, "registered")).toEqual({ status: "registered" });
    expect(chosen({ ...failed, status: "registered", attempt: 2 }, "failed")).toEqual({ status: "failed" });
    expect(chosen(failed, "open", true)).toEqual({ status: "open" });
  });

  it("keeps the last day of the Orientierungsprüfung, and how sure it is, when the repeat is registered", () => {
    const profile = { programme: law.id, studyStart: "WS 2026/27", track: "winter", leaveSemesters: [] };
    const lastDay = (state: ModuleState, today: string) => {
      const study = { ...studyOf(law, "winter", [state]), calendar: publishedCalendar(), profile };
      const { deadline, assumed, earlier } = ectsSummary(study, today).orientation ?? {};
      return { deadline, assumed, earlier };
    };
    const registered = { ...failed, ...chosen(failed, "registered") };
    // In the first semester the failure can only be from it; in the second the app no longer knows which of the two it was.
    const first = { deadline: "2027-09-30", assumed: undefined, earlier: undefined };
    const second = { deadline: "2028-03-31", assumed: true, earlier: "2027-09-30" };
    for (const state of [failed, registered]) {
      expect(lastDay(state, "2027-02-20")).toEqual(first);
      expect(lastDay(state, "2027-04-20")).toEqual(second);
    }
  });
});

describe("a module the second subject rules out", () => {
  const parts = ["bed-nwt-po2025", "bed-physik-po2025"];
  const nwt = (modules: ModuleState[]) =>
    ({
      catalog: catalogOf({ programme: "bed-nwt-po2025", parts }),
      modules,
      courses: [],
      calendar: { semesters: [] },
      profile: { studyStart: "WS 2026/27", track: "open", leaveSemesters: [] },
    }) as unknown as StudyData;
  const groups = (study: StudyData) => byBlock(study, moduleItems(study, timelineOf(study, "2026-12-14")));

  it("stays in the list with its grade once the student stored one, under 'Weitere', and is no row without", () => {
    const stored = groups(nwt([{ code: "BNWT02", status: "passed", grade: 1.3 }]));
    expect(stored.find((g) => g.label === "Weitere")?.items.map((i) => [i.module.code, i.state?.grade])).toEqual([
      ["BNWT02", 1.3],
    ]);
    const codes = groups(nwt([])).flatMap((g) => g.items.map((i) => i.module.code));
    expect(codes).toEqual(expect.arrayContaining(["BNWTE1", "BNWTE2"]));
    for (const code of ["BNWT02", "BNWT03", "BNWTE3"]) expect(codes).not.toContain(code);
  });
});
