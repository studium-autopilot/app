/**
 * The catalogs of B.Sc. Physik (PO 2022 and PO 2013) and M.Sc. Physik (PO 2025) with invented students: a complete plan passes, a
 * typical mistake fails, a small transcript gives the Gesamtnote worked out by hand, and the Orientierungsprüfung.
 */
import { describe, expect, it } from "vitest";
import bsc2013Json from "../../../data/catalogs/bsc-physik-po2013.json";
import bsc2022Json from "../../../data/catalogs/bsc-physik-po2022.json";
import mscJson from "../../../data/catalogs/msc-physik-po2025.json";
import type { ModuleState } from "../plan/status";
import { catalogModuleInText } from "../catalog/lookup";
import { retakeDeadline } from "../regulations/examDates";
import { examProcedureOf } from "../regulations/registry";
import { calendar, profile } from "../testFixtures";
import { catalogIssues } from "./check";
import { ectsSummary, type OwnCourse } from "./ects";
import { overallGrade } from "./grade";
import { planCheck } from "./plan";
import type { ProgrammeCatalog } from "./types";

const bsc2022 = bsc2022Json as unknown as ProgrammeCatalog;
const bsc2013 = bsc2013Json as unknown as ProgrammeCatalog;
const msc = mscJson as unknown as ProgrammeCatalog;

const planned = (code: string): ModuleState => ({ code, status: "planned" });
const passed = (code: string, grade?: number): ModuleState => ({
  code,
  status: "passed",
  ...(grade !== undefined ? { grade } : {}),
});
const course = (id: string, block: string, ects: number, grade?: number): OwnCourse => ({
  id,
  title: `Kurs ${id}`,
  ects,
  passed: true,
  block,
  ...(grade !== undefined ? { grade } : {}),
});
const failing = (check: ReturnType<typeof planCheck>) =>
  check.blocks.filter((b) => b.state !== "ok").map((b) => b.block);
const summary = (catalog: ProgrammeCatalog, modules: ModuleState[]) =>
  ectsSummary({ catalog, calendar, profile: profile({ track: "standard" }), modules, courses: [] }, "2027-03-01");

describe("B.Sc. Physik, PO 2022", () => {
  const fixed = ["PGK1", "PGK2", "PGKAM", "PGKOP", "MP1", "MP2", "MP3", "MP4", "BMEPAML", "BMEPKM", "BMEPKTP"];
  const theory = ["BMTPQM", "BMTPTDS", "BMTPKFT", "BMTPFQT", "PP1", "PP2", "PP3", "PHY-OP", "PHY-FINAL"];
  // Astronomie und Astrophysik with the written exam, Physik der Nanostrukturen without; Vertiefungsfach 3.
  const states = [...fixed, ...theory, "BMEPAAPK", "BMEPPN", "VF3"].map(planned);
  const courses = [
    course("e1", "ergaenzungBenotet", 9),
    course("e2", "ergaenzungBenotet", 6),
    course("e3", "ergaenzung", 9),
    course("u", "ueberfachlich", 9),
  ];

  it("is a consistent catalog", () => {
    expect(catalogIssues(bsc2022)).toEqual([]);
  });

  it("passes a complete plan of 240 ECTS", () => {
    const check = planCheck(bsc2022, states, courses, "standard");
    expect(failing(check)).toEqual([]);
    expect(check.ok).toBe(true);
  });

  it("fails with two Vertiefungsfächer or 9 instead of 15 graded Ergänzungs-ECTS", () => {
    expect(
      planCheck(bsc2022, [...states, planned("VF5")], courses, "standard").blocks.find(
        (b) => b.block === "vertiefungsfach",
      ),
    ).toMatchObject({
      count: { planned: 2, required: 1 },
      state: "over",
    });
    const noNano = states.map((s) => (s.code === "BMEPPN" ? planned("BMEPAAP") : s));
    // Astronomie und Astrophysik with and without the exam: the blocks don't tie the pairs (both are full), the catalog notes it.
    expect(failing(planCheck(bsc2022, noNano, courses, "standard"))).toEqual([]);
    const fewerSupplements = courses.filter((c) => c.id !== "e2");
    expect(failing(planCheck(bsc2022, states, fewerSupplements, "standard"))).toEqual(["ergaenzungBenotet"]);
  });

  it("weights the thesis module double: 93 : 48 of 141", () => {
    const transcript = [
      passed("PGK1", 2.0),
      passed("MP1", 1.0),
      passed("BMTPQM", 2.3),
      passed("VF3", 1.7),
      passed("PHY-FINAL", 1.3),
      passed("PP1"),
    ];
    // Without the thesis module: (12 · 2,0 + 9 · 1,0 + 12 · 2,3 + 21 · 1,7 + 6 · 3,0) / 60 = 114,3 / 60 = 1,905.
    // Gesamtnote (93 · 1,905 + 48 · 1,3) / 141 = 239,565 / 141 = 1,6990…, cut to 1,69.
    expect(overallGrade(bsc2022, transcript, "standard", [course("e", "ergaenzungBenotet", 6, 3.0)]).grade).toBe(1.69);
  });

  it("leaves Mathematik 4 out of the grade", () => {
    const transcript = [passed("PGK1", 2.0), passed("MP4", 4.0)];
    expect(overallGrade(bsc2022, transcript, "standard", []).grade).toBe(2.0);
  });

  it("needs both Grundkurse for the Orientierungsprüfung by the 4th semester", () => {
    expect(summary(bsc2022, [passed("PGK1", 2.7), passed("MP1", 2.0)]).orientation).toMatchObject({
      ects: 12,
      required: 24,
      met: false,
    });
    expect(summary(bsc2022, [passed("PGK1", 2.7), passed("PGK2", 3.0)]).orientation).toMatchObject({
      ects: 24,
      met: true,
    });
  });
});

describe("B.Sc. Physik, PO 2013", () => {
  const modules = [
    "PGK1",
    "PGK2",
    "PHY-PGK3",
    "MP1",
    "MP2",
    "MP3",
    "MP4",
    "PP1",
    "PP2",
    "PP3",
    "PHY-OP",
    "PHY-BA",
    "VF7",
  ];
  const basics = [
    "PHY-BMEPAAP",
    "PHY-BMEPAML",
    "PHY-BMEPKM",
    "PHY-BMEPKTP",
    "PHY-BMEPPN",
    "PHY-BMTPQM",
    "PHY-BMTPTDS",
    "PHY-BMTPKFT",
  ];
  const states = [...modules, ...basics].map(planned);
  const courses = [
    course("e1", "ergaenzungBenotet", 18),
    course("e2", "ergaenzung", 9),
    course("u", "ueberfachlich", 6),
  ];

  it("is a consistent catalog without a last study semester", () => {
    expect(catalogIssues(bsc2013)).toEqual([]);
    expect(bsc2013.rules.standard?.maxStudySemesters).toBeNull();
    expect(summary(bsc2013, []).finalDeadline).toBeNull();
  });

  it("passes a complete plan and fails without a Vertiefungsfach", () => {
    expect(planCheck(bsc2013, states, courses, "standard").ok).toBe(true);
    const short = states.filter((s) => s.code !== "VF7");
    expect(failing(planCheck(bsc2013, short, courses, "standard"))).toEqual(["vertiefungsfach"]);
  });

  it("shares the modules PO 2022 kept and keeps PO 2013's own Basismodule apart", () => {
    const facts = (catalog: ProgrammeCatalog, code: string) => {
      const m = catalog.modules.find((candidate) => candidate.code === code);
      return m && { title: m.title, titleEn: m.titleEn, ects: m.ects, graded: m.graded };
    };
    for (const code of ["PGK1", "MP1", "PP3", "VF7"]) expect(facts(bsc2013, code), code).toEqual(facts(bsc2022, code));
    expect(facts(bsc2013, "PHY-BMTPQM")).toMatchObject({ ects: 9, graded: true });
    expect(facts(bsc2022, "BMTPQM")).toMatchObject({ ects: 12, graded: true });
  });

  it("weights the Vertiefungsfach 20 %", () => {
    const transcript = [passed("PGK1", 2.0), passed("PHY-BA", 1.0), passed("VF7", 2.0)];
    // (12 · 2,0 + 12 · 1,0) / 24 = 1,5; Gesamtnote 0,8 · 1,5 + 0,2 · 2,0 = 1,6.
    expect(overallGrade(bsc2013, transcript, "standard", []).grade).toBe(1.6);
  });

  it("needs one Grundkurs and one Mathematik for the Orientierungsprüfung by the 3rd semester (AT § 9, BT § 8)", () => {
    const orientation = (...modules: ModuleState[]) => summary(bsc2013, modules).orientation;
    expect(orientation(passed("PGK2", 2.0), passed("MP1", 3.0))).toMatchObject({ ects: 21, required: 21, met: true });
    // Both Grundkurse have more CP than it asks for, and still no Mathematik.
    expect(orientation(passed("PGK1", 3.0), passed("PGK2", 2.0))).toMatchObject({ ects: 12, met: false });
    expect(bsc2013.rules.standard?.orientation?.deadlineStudySemester).toBe(3);
  });
});

describe("Physik's printed codes in course titles", () => {
  it("find the prefixed module by the code the handbook prints", () => {
    expect(catalogModuleInText(bsc2013, "Übung PGK3")?.code).toBe("PHY-PGK3");
    expect(catalogModuleInText(bsc2013, "BMEPAAP Astronomie und Astrophysik")?.code).toBe("PHY-BMEPAAP");
    expect(catalogModuleInText(bsc2013, "Orientierungspraktikum OP")?.code).toBe("PHY-OP");
    expect(catalogModuleInText(bsc2022, "BMEPAAP Astronomie und Astrophysik")?.code).toBe("BMEPAAP");
    expect(catalogModuleInText(bsc2022, "Mündliche Prüfungen FINAL")?.code).toBe("PHY-FINAL");
  });

  it("leave BA and MA to their full code: they name the degrees in titles of every programme", () => {
    expect(catalogModuleInText(msc, "Kolloquium MA")).toBeNull();
    expect(catalogModuleInText(msc, "Kolloquium PHY-MA")?.code).toBe("PHY-MA");
    expect(catalogModuleInText(bsc2013, "Infotag BA/MA Physik")).toBeNull();
    expect(catalogModuleInText(bsc2013, "Abschluss PHY-BA")?.code).toBe("PHY-BA");
  });
});

describe("M.Sc. Physik, PO 2025", () => {
  it("passes the three modules and takes the thesis grade alone", () => {
    expect(catalogIssues(msc)).toEqual([]);
    const states = ["FSMA", "MKPP", "PHY-MA"].map(planned);
    expect(planCheck(msc, states, [], "standard").ok).toBe(true);
    expect(overallGrade(msc, [passed("FSMA"), passed("MKPP"), passed("PHY-MA", 1.7)], "standard", []).grade).toBe(1.7);
  });

  it("dates no retake: § 8's deadlines depend on the student's Bachelor, which the app doesn't know", () => {
    const procedure = examProcedureOf("msc-physik-po2025");
    expect(procedure?.id).toBe("mrpo2021-physik-msc");
    expect(procedure && retakeDeadline(procedure, "WS 2025/26")).toBeNull();
    expect(procedure?.retake.maxAttempts).toBe(3);
  });
});
