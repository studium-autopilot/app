/**
 * The Nebenfach Erziehungswissenschaft under its own general part of 2012 as amended from WS 2018/19, which students who began
 * before WS 2026/27 keep until 31.03.2030, with invented students: a complete plan in each Studienschwerpunkt passes, a typical
 * mistake fails, the Fachnote is worked out by hand from BT § 10. Its AT leaves the degree to the Hauptfach's ordinance (§ 1 Abs. 1
 * S. 2, § 24 Abs. 1 S. 2), so its frame `krpo2021` stands only for the pairing: it joins any Hauptfach whose frame takes any
 * frame's Nebenfach, under that frame's Gesamtnote, and keeps its own exam rules.
 */
import { describe, expect, it } from "vitest";
import baJson from "../../../data/catalogs/ba-erziehungswissenschaft-po2018.json";
import hfEthJson from "../../../data/catalogs/hf-ethnologie-po2020.json";
import nfJson from "../../../data/catalogs/nf-erziehungswissenschaft-po2018.json";
import { catalogOf, headedDegree, partOptions, partSlot } from "../catalog/degree";
import { frameOf } from "../catalog/frames";
import type { ModuleState } from "../plan/status";
import { examProcedureOf, studyRulesOf } from "../regulations/registry";
import { calendar, profile } from "../testFixtures";
import { catalogIssues } from "./check";
import { ectsSummary } from "./ects";
import { overallGrade } from "./grade";
import { planCheck } from "./plan";
import type { ProgrammeCatalog, TrackRules } from "./types";

const nf = nfJson as unknown as ProgrammeCatalog;
const ba = baJson as unknown as ProgrammeCatalog;
const hfEth = hfEthJson as unknown as ProgrammeCatalog;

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

describe("Nebenfach Erziehungswissenschaft, PO 2018 (AT and BT of 2012, amended 2018)", () => {
  const common = ["AEWNF-1", "AEWNF-2", "AEWNF-3", "EWSA-4", "AEWNF-5", "AEWNF-6"];

  it("passes a complete plan in either Studienschwerpunkt", () => {
    expect(failing(planCheck(nf, [...common, "EWSA-7a", "AEWNF-8a"].map(planned), [], "socialWork"))).toEqual([]);
    expect(planCheck(nf, [...common, "EWSA-7b", "AEWNF-8b"].map(planned), [], "adultEducation").ok).toBe(true);
  });

  it("fails a plan that takes module 8a as a Zusatzleistung", () => {
    const check = planCheck(
      nf,
      asAdditional([...common, "EWSA-7a", "AEWNF-8a"].map(planned), "AEWNF-8a"),
      [],
      "socialWork",
    );
    expect(failing(check)).toEqual([["vertiefung", "under"]]);
    expect(check.ok).toBe(false);
  });

  it("shares modules 4, 7a and 7b with the B.A. Erziehungswissenschaft as one module each", () => {
    for (const code of ["EWSA-4", "EWSA-7a", "EWSA-7b"]) {
      const [mine, theirs] = [nf, ba].map((c) => c.modules.find((m) => m.code === code));
      const facts = (m: typeof mine) =>
        m && {
          title: m.title,
          titleEn: m.titleEn,
          ects: m.ects,
          graded: m.graded,
          assessment: m.assessment,
          offered: m.offered,
        };
      expect(facts(mine), code).toEqual(facts(theirs));
    }
  });

  it("takes the CP-weighted mean of the graded modules, two decimals cut; module 1 is ungraded (BT § 10, AT § 24 Abs. 2)", () => {
    const transcript = [
      passed("AEWNF-1"),
      passed("AEWNF-2", 2.0),
      passed("AEWNF-3", 1.7),
      passed("EWSA-4", 2.3),
      passed("AEWNF-5", 1.3),
      passed("AEWNF-6", 2.7),
      passed("EWSA-7a", 1.0),
      passed("AEWNF-8a", 2.0),
    ];
    // 6 · (2,0 + 1,7 + 1,3 + 2,7) + 9 · 2,3 + 12 · 1,0 + 9 · 2,0 = 46,2 + 20,7 + 12,0 + 18,0 = 96,9; 96,9 / 54 = 1,7944…, cut to 1,79.
    expect(overallGrade(nf, transcript, "socialWork").grade).toBe(1.79);
  });

  it("has no Orientierungsprüfung, all exams by FS 12, its own AT's exam rules, and runs until 31.03.2030", () => {
    const summary = ectsSummary(
      { catalog: nf, calendar, profile: profile({ track: "socialWork" }), modules: [passed("AEWNF-1")], courses: [] },
      "2027-03-01",
    );
    expect(summary).toMatchObject({ orientation: null, additionalMax: null });
    expect((nf.rules.socialWork as TrackRules).maxStudySemesters).toBe(12);
    expect(examProcedureOf("nf-erziehungswissenschaft-po2018")).toMatchObject({
      id: "ew-nf2012",
      withdrawal: { writtenWorkingDays: 7, oralWorkingDays: 7 },
    });
    expect(studyRulesOf("nf-erziehungswissenschaft-po2018")?.po).toMatchObject({
      from: "WS 2018/19",
      until: "2030-03-31",
    });
  });
});

describe("degrees with the Nebenfach Erziehungswissenschaft 2018", () => {
  it("heads none on its own", () => {
    expect(headedDegree({ programme: "nf-erziehungswissenschaft-po2018" })).toBeNull();
  });

  it("is offered to Hauptfächer whose frame takes any frame's Nebenfach", () => {
    for (const id of ["krpo2021", "aow2012"]) {
      const frame = frameOf(id);
      const slot = frame && partSlot(frame);
      if (!frame || !slot) throw new Error(`${id} has no Nebenfach slot`);
      expect(
        partOptions(frame, slot, []).map((p) => p.id),
        id,
      ).toContain("nf-erziehungswissenschaft-po2018");
    }
  });

  it("with Hauptfach Ethnologie: 180 CP, the Fachnoten weighed five to three by the Hauptfach's AT (AOW § 29 Abs. 2)", () => {
    const degree = catalogOf({
      programme: "hf-ethnologie-po2020",
      parts: ["hf-ethnologie-po2020", "nf-erziehungswissenschaft-po2018"],
    });
    expect(degree.id).toBe("aow2012:hf-ethnologie-po2020+nf-erziehungswissenschaft-po2018");
    expect((degree.rules.socialWork as TrackRules).totalEcts).toBe(180);
    expect(catalogIssues(degree)).toEqual([]);
    const hf = [
      ...["EIN", "METH-1", "KLA", "ANT-AKT", "QUALI", "KREA"].map((code) => passed(`ETH-${code}`)),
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
    expect(overallGrade(hfEth, hf, "standard").grade).toBe(1.79);
    const grade = overallGrade(degree, [...hf, passed("AEWNF-2", 2.0), passed("EWSA-4", 1.7)], "socialWork");
    // Nebenfach (6 · 2,0 + 9 · 1,7) / 15 = 1,82. (5 · 1,79 + 3 · 1,82) / 8 = 14,41 / 8 = 1,8012… → 1,80.
    expect(grade.parts?.map((p) => p.mean)).toEqual([1.79, 1.82]);
    expect(grade.grade).toBe(1.8);
  });
});
