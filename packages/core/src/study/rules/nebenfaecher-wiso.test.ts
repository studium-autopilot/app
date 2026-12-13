/**
 * Nebenfächer of the Kombinationsstudiengang B.A. from the Wirtschafts- und Sozialwissenschaftliche Fakultät's neighbours, with
 * invented students: Erziehungswissenschaft (PO 2026, both Profilbereiche). A complete plan passes, a typical mistake fails, and the
 * Fachgesamtnote is worked out by hand from the Besonderer Teil.
 */
import { describe, expect, it } from "vitest";
import ezwJson from "../../../data/catalogs/nf-erziehungswissenschaft-po2026.json";
import sawJson from "../../../data/catalogs/ba-soziale-arbeit-und-weiterbildung-po2026.json";
import type { ModuleState } from "../plan/status";
import { examProcedureOf } from "../regulations/registry";
import { calendar, profile } from "../testFixtures";
import { ectsSummary } from "./ects";
import { overallGrade } from "./grade";
import { planCheck } from "./plan";
import type { ProgrammeCatalog } from "./types";

const ezw = ezwJson as unknown as ProgrammeCatalog;
const saw = sawJson as unknown as ProgrammeCatalog;

const planned = (code: string): ModuleState => ({ code, status: "planned" });
const passed = (code: string, grade?: number): ModuleState => ({ code, status: "passed", ...(grade !== undefined ? { grade } : {}) });
const asAdditional = (states: readonly ModuleState[], code: string) => states.map((s) => (s.code === code ? { ...s, additional: true } : s));
const failing = (check: ReturnType<typeof planCheck>) => check.blocks.filter((b) => b.state !== "ok").map((b) => [b.block, b.state]);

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
    expect(failing(planCheck(ezw, asAdditional(socialWork, "EWNF-7a"), [], "socialWork"))).toEqual([["profil", "under"]]);
  });

  it("shares modules 5 and 9 with the B.A. Soziale Arbeit und Weiterbildung as one module each", () => {
    for (const code of ["SAW-4", "SAW-14"]) {
      const [mine, theirs] = [ezw, saw].map((c) => c.modules.find((m) => m.code === code));
      expect(mine && { title: mine.title, ects: mine.ects, graded: mine.graded }).toEqual(theirs && { title: theirs.title, ects: theirs.ects, graded: theirs.graded });
    }
  });

  it("takes the CP-weighted mean of the graded modules of the chosen Profilbereich (BT § 9)", () => {
    const transcript = [
      passed("EWNF-1", 2.0), passed("EWNF-2", 1.7), passed("EWNF-3", 2.3), passed("EWNF-4"), passed("SAW-4", 1.3), passed("EWNF-6", 3.0),
      passed("SAW-14"), passed("EWNF-7a", 1.0), passed("EWNF-7b", 2.0), passed("EWNF-8b", 2.7),
    ];
    // Common: 6 · 2,0 + 6 · 1,7 + 9 · 2,3 + 6 · 1,3 + 6 · 3,0 = 68,7 over 33 CP; modules 4 and 9 are ungraded.
    // Sozialpädagogik: (68,7 + 12 · 1,0) / 45 = 80,7 / 45 = 1,7933…, cut to 1,79.
    expect(overallGrade(ezw, transcript, "socialWork").grade).toBe(1.79);
    // Erwachsenenbildung: (68,7 + 6 · 2,0 + 6 · 2,7) / 45 = 96,9 / 45 = 2,1533…, cut to 2,15.
    expect(overallGrade(ezw, transcript, "adultEducation").grade).toBe(2.15);
  });

  it("has no Orientierungsprüfung, a cap of 10 additional CP and the KRPO's exam rules", () => {
    const summary = ectsSummary({ catalog: ezw, calendar, profile: profile({ track: "socialWork" }), modules: [passed("EWNF-1", 2.0)], courses: [] }, "2027-03-01");
    expect(summary).toMatchObject({ orientation: null, additionalMax: 10 });
    expect(examProcedureOf("nf-erziehungswissenschaft-po2026")?.id).toBe("krpo2021-uni");
  });
});
