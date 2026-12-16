import { bundledCatalog, catalogOf, gradeGroups, type ModuleState, type ProgrammeCatalog, type StudyData } from "@studium-autopilot/core";
import { describe, expect, it } from "vitest";
import { attemptChoices, gradeParts, orientationSlots } from "./studyModel";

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
    const alone = gradeGroups(bundledCatalog(BED), graded, "withThesis").reduce((total, group) => total + group.total, 0);
    expect(parts[0]?.total).toBe(alone);
    expect(parts.reduce((total, part) => total + part.weight, 0)).toBeCloseTo(1);
  });

  it("has no thesis row where the thesis is written in another subject", () => {
    expect(gradeParts(studyOf(bed, "withoutThesis", graded)).map((part) => part.name)).not.toContain("Abschlussarbeit");
  });
});

describe("orientationSlots", () => {
  const ecoba = bundledCatalog("ecoba-po2023");

  it("fills a part's own rule, not the track's", () => {
    const study = studyOf(ecoba, "economics");
    expect(orientationSlots(study, ["B110"])).toEqual(["B110", null, null, null]);
    expect(orientationSlots(study, ["B110"], { modules: ["B110", "S100"], requiredEcts: 12, deadlineStudySemester: 2 })).toEqual(["B110", null]);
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
});
