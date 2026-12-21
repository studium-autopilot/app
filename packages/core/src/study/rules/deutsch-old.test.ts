/**
 * The Deutsches Seminar's older POs students still finish under, with invented students: B.A. Germanistik PO 2012 (Hauptfach,
 * Nebenfach) and B.Ed. Deutsch mit Studienanteilen DaZ 2015. A complete plan passes, a typical mistake fails, the
 * Orientierungsprüfung, each Fachnote and two composed degrees' Gesamtnoten worked out by hand.
 */
import { describe, expect, it } from "vitest";
import dazJson from "../../../data/catalogs/bed-deutsch-po2015.json";
import hfJson from "../../../data/catalogs/hf-germanistik-po2012.json";
import nfJson from "../../../data/catalogs/nf-germanistik-po2012.json";
import { catalogOf } from "../catalog/degree";
import { catalogModuleInText, titleModuleCode } from "../catalog/lookup";
import type { ModuleState } from "../plan/status";
import { studyRulesOf } from "../regulations/registry";
import { calendar, profile } from "../testFixtures";
import { ectsSummary, type OwnCourse } from "./ects";
import { overallGrade } from "./grade";
import { planCheck } from "./plan";
import type { ProgrammeCatalog } from "./types";

const hf = hfJson as unknown as ProgrammeCatalog;
const nf = nfJson as unknown as ProgrammeCatalog;
const daz = dazJson as unknown as ProgrammeCatalog;

const planned = (code: string): ModuleState => ({ code, status: "planned" });
const passed = (code: string, grade?: number): ModuleState => ({
  code,
  status: "passed",
  ...(grade !== undefined ? { grade } : {}),
});
const failing = (check: ReturnType<typeof planCheck>) =>
  check.blocks.filter((b) => b.state !== "ok").map((b) => b.block);
const H = (n: string) => `GERHF-GER-BA-${n}`;
const N = (n: string) => `GERNF-GER-BA-${n}`;
const D = (n: number) => `DEUDAZ-DEU-BE-${n}`;
/** The 21 CP of überfachliche Kompetenzen, as courses of the Studium Professionale the student enters. */
const keySkills: OwnCourse[] = [{ id: "1", title: "Schreibwerkstatt", ects: 21, passed: true, block: "keySkills" }];

describe("B.A. Germanistik PO 2012, Hauptfach", () => {
  const compulsory = ["01", "02", "03", "04", "05", "06", "07", "08", "12"].map(H);

  it("runs until 30 September 2028 under the Neuphilologie AT 2017", () => {
    expect(studyRulesOf("hf-germanistik-po2012")?.po.until).toBe("2028-09-30");
    expect(hf.part?.frame).toBe("neuphil2017");
  });

  it("passes one Spezialisierungsmodul and the überfachliche Kompetenzen, 120 CP, and fails with two and none", () => {
    const check = planCheck(hf, [...compulsory, H("10")].map(planned), keySkills, "standard");
    expect(failing(check)).toEqual([]);
    expect(check.blocks.reduce((total, b) => total + b.ects, 0)).toBe(120);
    expect(failing(planCheck(hf, [...compulsory, H("09"), H("11")].map(planned), [], "standard"))).toEqual([
      "specialisation",
      "keySkills",
    ]);
  });

  it("has the Orientierungsprüfung in two of GER-BA-01 to -03", () => {
    const summary = ectsSummary(
      {
        catalog: hf,
        calendar,
        profile: profile({ track: "standard" }),
        modules: [passed(H("01"), 2.0), passed(H("03"), 2.3)],
        courses: [],
      },
      "2027-03-01",
    );
    expect(summary.orientation).toMatchObject({ ects: 12, met: true });
  });

  it("weighs the Bachelorarbeit 20 %, GER-BA-04 to -06 and the Spezialisierungsmodul 80 %", () => {
    const transcript = [passed(H("12"), 1.0), passed(H("04"), 2.0), passed(H("09"), 1.3), passed(H("01"), 4.0)];
    // Rest (9 · 2,0 + 18 · 1,3) / 27 = 1,5333…; 0,2 · 1,0 + 0,8 · 1,5333… = 1,4266…, cut to 1,42.
    expect(overallGrade(hf, transcript, "standard", keySkills).grade).toBe(1.42);
  });
});

describe("B.A. Germanistik PO 2012, Nebenfach", () => {
  const base = ["01", "02", "03", "07"].map(N);

  it("passes two of GER-BA-04 to -06 and one Spezialisierungsmodul, and fails with all three", () => {
    expect(planCheck(nf, [...base, N("04"), N("05"), N("10")].map(planned), [], "standard").ok).toBe(true);
    expect(failing(planCheck(nf, [...base, N("04"), N("05"), N("06")].map(planned), [], "standard"))).toEqual([
      "core",
      "specialisation",
    ]);
  });

  it("averages the two chosen modules and the Spezialisierungsmodul by ECTS", () => {
    const transcript = [passed(N("04"), 2.0), passed(N("05"), 1.3), passed(N("10"), 1.7), passed(N("01"), 1.0)];
    // (9 · 2,0 + 9 · 1,3 + 12 · 1,7) / 30 = 50,1 / 30 = 1,67.
    expect(overallGrade(nf, transcript, "standard").grade).toBe(1.67);
  });
});

describe("B.Ed. Deutsch mit Studienanteilen DaZ 2015", () => {
  const all = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(D);

  it("runs until 31 March 2028 and passes 81 CP, 87 with the Bachelorarbeit", () => {
    expect(studyRulesOf("bed-deutsch-po2015")?.po.until).toBe("2028-03-31");
    expect(planCheck(daz, all.map(planned), [], "withoutThesis").ok).toBe(true);
    expect(planCheck(daz, [...all, D(11)].map(planned), [], "withThesis").ok).toBe(true);
  });

  it("counts DEU-BE-7 to -9 twice, leaves out DEU-BE-1 to -3 and the thesis, and refuses a grade no exam gives", () => {
    const transcript = [passed(D(4), 2.0), passed(D(7), 1.0), passed(D(1), 3.0), passed(D(11), 1.0)];
    // (12 · 2,0 + 9 · 1,0 · 2) / (12 + 18) = 42 / 30 = 1,4.
    expect(overallGrade(daz, transcript, "withThesis").grade).toBe(1.4);
    expect(overallGrade(daz, [passed(D(5), 0.7)], "withoutThesis").invalid).toEqual([D(5)]);
  });
});

describe("composed degrees", () => {
  it("B.A. Germanistik PO 2012 takes a KRPO Nebenfach and weighs the Fachnoten 5 : 3", () => {
    const degree = catalogOf({ programme: "hf-germanistik-po2012", parts: ["hf-germanistik-po2012", "nf-bwl-po2023"] });
    expect(degree.id).toBe("neuphil2017:hf-germanistik-po2012+nf-bwl-po2023");
    const transcript = [
      passed(H("12"), 1.0),
      passed(H("04"), 2.0),
      passed(H("09"), 1.3),
      passed("B110", 2.3),
      passed("S100", 1.7),
    ];
    // Hauptfach 1,42 (above); Nebenfach (6 · 2,3 + 6 · 1,7) / 12 = 2,0; (5 · 1,42 + 3 · 2,0) / 8 = 1,6375, cut to 1,63.
    const grade = overallGrade(degree, transcript, degree.undecidedTrack);
    expect(grade.parts?.map((p) => p.mean)).toEqual([1.42, 2]);
    expect(grade.grade).toBe(1.63);
  });

  it("B.Ed. Deutsch (DaZ) and Wirtschaftswissenschaft, the Bachelorarbeit in Deutsch, scales 43 : 43 : 5", () => {
    const degree = catalogOf({ programme: "bed-deutsch-po2015", parts: ["bed-deutsch-po2015", "bed-wiwi-po2015"] });
    const track = degree.tracks.find((t) => t.name === "Bachelorarbeit in Deutsch")?.id ?? "";
    const grade = overallGrade(
      degree,
      [passed(D(4), 2.0), passed(D(7), 1.0), passed("L100", 1.3), passed(D(11), 1.0)],
      track,
    );
    // Deutsch 1,4 (above), Wirtschaftswissenschaft 1,3; (43 · 1,4 + 43 · 1,3 + 5 · 1,0) / 91 = 121,1 / 91 = 1,330…, cut to 1,3.
    expect(grade.grade).toBe(1.3);
  });
});

describe("ILIAS titles print the bare codes of the older POs", () => {
  it("finds the prefixed module of the student's own catalog, alone and in a composed degree", () => {
    expect(
      catalogModuleInText(hf, "GER-BA-01 Einführung in die Neuere deutsche Literaturwissenschaft (WS 2026/27)")?.code,
    ).toBe(H("01"));
    expect(catalogModuleInText(nf, "GER-BA-11 Erweiterungsmodul")?.code).toBe(N("11"));
    expect(catalogModuleInText(daz, "DEU-BE-1 Methodische Grundlagen")?.code).toBe(D(1));
    expect(catalogModuleInText(daz, "DEU-BE-11")?.code).toBe(D(11));
    const ba = catalogOf({ programme: "hf-germanistik-po2012", parts: ["hf-germanistik-po2012", "nf-bwl-po2023"] });
    expect(titleModuleCode(ba, "GER-BA-12 Prüfungsmodul")).toBe(H("12"));
    const bed = catalogOf({ programme: "bed-deutsch-po2015", parts: ["bed-deutsch-po2015", "bed-wiwi-po2015"] });
    expect(titleModuleCode(bed, "DEU-BE-3 Grundlagen der Sprachwissenschaft")).toBe(D(3));
  });
});
