/**
 * The Psychologie catalogs with invented students: a complete plan passes, a typical mistake fails, and a small transcript gives
 * the Gesamtnote worked out by hand. Also the three printed codes the 2026 amendments gave another module: a title printing
 * them lands on the module of the student's own catalog, and the study start picks the PO.
 */
import { describe, expect, it } from "vitest";
import b21Json from "../../../data/catalogs/bsc-psychologie-po2021.json";
import b26Json from "../../../data/catalogs/bsc-psychologie-po2026.json";
import p21Json from "../../../data/catalogs/bsc-psychologie-polyvalent-po2021.json";
import p26Json from "../../../data/catalogs/bsc-psychologie-polyvalent-po2026.json";
import klippJson from "../../../data/catalogs/msc-klinische-psychologie-und-psychotherapie-po2023.json";
import m21Json from "../../../data/catalogs/msc-psychologie-po2021.json";
import m24Json from "../../../data/catalogs/msc-psychologie-po2024.json";
import { moduleCodeInText } from "../../moduleCode";
import { catalogModuleInText } from "../catalog/lookup";
import { defaultPo, familyOf, poChoices } from "../catalog/poChoice";
import type { ModuleState } from "../plan/status";
import { examProcedureOf } from "../regulations/registry";
import { profile, studyData } from "../testFixtures";
import { studyProgress } from "../view/progress";
import { overallGrade } from "./grade";
import { planCheck } from "./plan";
import type { ProgrammeCatalog } from "./types";

const b21 = b21Json as unknown as ProgrammeCatalog;
const b26 = b26Json as unknown as ProgrammeCatalog;
const p21 = p21Json as unknown as ProgrammeCatalog;
const p26 = p26Json as unknown as ProgrammeCatalog;
const m21 = m21Json as unknown as ProgrammeCatalog;
const m24 = m24Json as unknown as ProgrammeCatalog;
const klipp = klippJson as unknown as ProgrammeCatalog;

const planned = (code: string): ModuleState => ({ code, status: "planned" });
const passed = (code: string, grade?: number): ModuleState => ({
  code,
  status: "passed",
  ...(grade !== undefined ? { grade } : {}),
});
/** Every module of the catalog planned, except the alternatives the student doesn't take. */
const allBut = (catalog: ProgrammeCatalog, ...left: string[]) =>
  catalog.modules.filter((m) => !left.includes(m.code)).map((m) => planned(m.code));
/** The plan with one module marked as a Zusatzleistung: it no longer counts toward the degree. */
const asAdditional = (states: readonly ModuleState[], code: string) =>
  states.map((s) => (s.code === code ? { ...s, additional: true } : s));
const failing = (catalog: ProgrammeCatalog, states: readonly ModuleState[]) =>
  planCheck(catalog, states, [], "standard")
    .blocks.filter((b) => b.state !== "ok")
    .map((b) => [b.block, b.state]);

describe("B.Sc. Psychologie, PO 2026", () => {
  it("fills every block with its compulsory modules alone", () => {
    expect(failing(b26, [])).toEqual([]);
    expect(failing(b26, allBut(b26))).toEqual([]);
  });

  it("misses the Übergreifende Veranstaltungen with the Laborpraktikum marked as a Zusatzleistung", () => {
    expect(failing(b26, asAdditional(allBut(b26), "PSYLABPRAK"))).toEqual([["crossCutting", "under"]]);
  });

  it("weights graded modules by their ECTS, leaves the ungraded Laborpraktikum out and cuts to two decimals", () => {
    const transcript = [
      passed("PSYALG1", 1.7),
      passed("PSYWISS2", 2.3),
      passed("BPSY-PSYDIAG", 1.0),
      passed("PSYLABPRAK"),
      passed("PSYTHES", 1.3),
    ];
    // (6 · 1,7 + 12 · 2,3 + 3 · 1,0 + 15 · 1,3) / 36 = 60,3 / 36 = 1,675, cut to 1,67.
    const grade = overallGrade(b26, transcript, "standard");
    expect(grade.grade).toBe(1.67);
    expect(grade.missing).toEqual([]);
  });
});

describe("B.Sc. Psychologie, PO 2021", () => {
  // Three of the four Anwendungsfächer, one Vertiefung.
  const plan = allBut(b21, "PSYWKM", "PSYVWKM", "PSYVPAED");

  it("passes three Anwendungsfächer and one Vertiefung", () => {
    expect(failing(b21, plan)).toEqual([]);
  });

  it("fails two Anwendungsfächer, and a second Vertiefung", () => {
    expect(
      failing(
        b21,
        plan.filter((s) => s.code !== "PSYPAED"),
      ),
    ).toEqual([["applied", "under"]]);
    expect(failing(b21, [...plan, planned("PSYVWKM")])).toEqual([["appliedDeepening", "over"]]);
  });

  it("counts the 6-ECTS PSYDIAG of this PO, which the PO 2026 catalog writes as BPSY-PSYDIAG with 3", () => {
    const transcript = [passed("PSYDIAG", 2.0), passed("PSYPRAK"), passed("PSYVWIRT", 1.0)];
    // (6 · 2,0 + 12 · 1,0) / 18 = 24 / 18 = 1,333…, cut to 1,33; the Praktikum is ungraded.
    expect(overallGrade(b21, transcript, "standard").grade).toBe(1.33);
  });
});

describe("B.Sc. Psychologie polyvalent", () => {
  it("passes a complete plan with Wirtschaftspsychologie as the elective Anwendungsfach, under either PO", () => {
    expect(failing(p26, allBut(p26, "PSYWKM"))).toEqual([]);
    expect(failing(p21, allBut(p21, "PSYWKM"))).toEqual([]);
  });

  it("fails with both PSYWIRT and PSYWKM, and with neither", () => {
    expect(failing(p26, allBut(p26))).toEqual([["appliedElective", "over"]]);
    expect(failing(p21, allBut(p21, "PSYWKM", "PSYWIRT"))).toEqual([["appliedElective", "under"]]);
  });

  it("weights the 9-ECTS Klinische Psychologie of the PO 2026 and leaves the placements out", () => {
    const transcript = [
      passed("PPSY-PSYKLIN", 2.0),
      passed("PPSYMED", 1.3),
      passed("PPSYPRAK1"),
      passed("PPSYPRAK2"),
      passed("PPSYTHES", 1.7),
    ];
    // (9 · 2,0 + 4 · 1,3 + 12 · 1,7) / 25 = 43,6 / 25 = 1,744, cut to 1,74.
    expect(overallGrade(p26, transcript, "standard").grade).toBe(1.74);
  });
});

describe("M.Sc. Psychologie", () => {
  it("passes the PO 2024 with two of three electives and the external Praktikum", () => {
    expect(failing(m24, allBut(m24, "MPSYELC3", "MPSYDIAG"))).toEqual([]);
  });

  it("fails the PO 2024 with both MPSYPRAK and MPSYDIAG, or a third elective", () => {
    expect(failing(m24, allBut(m24, "MPSYELC3"))).toEqual([["practice", "over"]]);
    expect(failing(m24, allBut(m24, "MPSYDIAG"))).toEqual([["electives", "over"]]);
  });

  it("passes the PO 2021 with MPSYELC4 alone as its 12 elective ECTS, and fails with one 6-ECTS elective", () => {
    expect(failing(m21, allBut(m21, "MPSYELC1", "MPSYELC2", "MPSYELC3"))).toEqual([]);
    expect(failing(m21, allBut(m21, "MPSYELC2", "MPSYELC3", "MPSYELC4"))).toEqual([["electives", "under"]]);
  });

  it("marks the 3rd Fachsemester for a semester abroad under either PO (the department's outgoings page)", () => {
    for (const catalog of [m24, m21])
      expect(catalog.rules.standard?.milestones, catalog.id).toEqual([{ kind: "studyAbroad", studySemester: 3 }]);
  });

  it("forms the Gesamtnote with one decimal, cut", () => {
    const transcript = [passed("MPSYKOGP", 2.3), passed("MPSYELC1", 1.0), passed("MPSYPRAK"), passed("MPSYTHES", 1.7)];
    // (12 · 2,3 + 6 · 1,0 + 30 · 1,7) / 48 = 84,6 / 48 = 1,7625, cut to 1,7; the Praktikum is ungraded.
    expect(overallGrade(m24, transcript, "standard").grade).toBe(1.7);
  });
});

describe("M.Sc. Klinische Psychologie und Psychotherapie", () => {
  it("passes every module planned, and misses the Praxismodule with the BQT III marked as a Zusatzleistung", () => {
    expect(failing(klipp, allBut(klipp))).toEqual([]);
    expect(failing(klipp, asAdditional(allBut(klipp), "M_KliPP_BQTIII"))).toEqual([["practice", "under"]]);
  });

  it("forms the Gesamtnote with one decimal, cut, without the ungraded seminar", () => {
    const transcript = [
      passed("M_KliPP_WV", 1.3),
      passed("M_KliPP_BQTIII", 2.0),
      passed("M_KliPP_S"),
      passed("M_KliPP_MA", 1.7),
    ];
    // (10 · 1,3 + 20 · 2,0 + 30 · 1,7) / 60 = 104 / 60 = 1,733…, cut to 1,7.
    expect(overallGrade(klipp, transcript, "standard").grade).toBe(1.7);
  });
});

describe("Psychologie codes in titles", () => {
  it("find the distinctive codes anywhere, and never a word", () => {
    expect(moduleCodeInText("PSYALG1 Allgemeine Psychologie 1 (Vorlesung B)")).toBe("PSYALG1");
    expect(moduleCodeInText("M_KliPP_BQTIII: Angewandte Praxis")).toBe("M_KliPP_BQTIII");
    expect(moduleCodeInText("MPSYELC2 Computational Psychology")).toBe("MPSYELC2");
    expect(moduleCodeInText("EINFÜHRUNG IN DIE PSYCHOLOGIE")).toBeNull();
  });

  it("give a printed code the 2026 amendments changed to the module of the student's own PO", () => {
    expect(moduleCodeInText("PSYDIAG Basis Diagnostik")).toBeNull();
    expect(catalogModuleInText(b26, "PSYDIAG Basis Diagnostik")?.code).toBe("BPSY-PSYDIAG");
    expect(catalogModuleInText(b21, "PSYDIAG Basis Diagnostik")?.code).toBe("PSYDIAG");
    expect(catalogModuleInText(p26, "PSYKLIN Klinische Psychologie")?.code).toBe("PPSY-PSYKLIN");
    expect(catalogModuleInText(p21, "PSYEINF Einführung")?.code).toBe("PSYEINF");
  });

  it("find a prefixed code only in the PO that has it, never the other PO's module of the same printed code", () => {
    expect(moduleCodeInText("PPSY-PSYKLIN Klinische Psychologie")).toBe("PPSY-PSYKLIN");
    expect(catalogModuleInText(p26, "PPSY-PSYKLIN Klinische Psychologie")).toMatchObject({
      code: "PPSY-PSYKLIN",
      ects: 9,
    });
    expect(catalogModuleInText(p21, "PPSY-PSYKLIN Klinische Psychologie")).toBeNull();
    expect(catalogModuleInText(b21, "BPSY-PSYDIAG Basis Diagnostik")).toBeNull();
    expect(catalogModuleInText(b26, "BPSY-PSYDIAG Basis Diagnostik")).toMatchObject({ code: "BPSY-PSYDIAG", ects: 3 });
  });
});

describe("Psychologie POs by study start", () => {
  const today = "2026-12-12";

  it("lists each programme once, its POs newest first", () => {
    expect(familyOf("bsc-psychologie-po2021")?.pos.map((p) => p.id)).toEqual([
      "bsc-psychologie-po2026",
      "bsc-psychologie-po2021",
    ]);
    expect(familyOf("msc-psychologie-po2024")?.pos.map((p) => p.id)).toEqual([
      "msc-psychologie-po2024",
      "msc-psychologie-po2021",
    ]);
    expect(familyOf("msc-klinische-psychologie-und-psychotherapie-po2023")?.pos).toHaveLength(1);
  });

  it("keep an earlier Bachelor start on the PO 2021 until 31.03.2031, with the switch to the PO 2026 offered", () => {
    const family = familyOf("bsc-psychologie-polyvalent-po2021");
    if (!family) throw new Error("no family");
    expect(poChoices(family, "WS 2024/25", today).map((p) => p.id)).toEqual([
      "bsc-psychologie-polyvalent-po2026",
      "bsc-psychologie-polyvalent-po2021",
    ]);
    expect(defaultPo(family, "WS 2024/25", today)).toBe("bsc-psychologie-polyvalent-po2021");
    expect(defaultPo(family, "WS 2026/27", today)).toBe("bsc-psychologie-polyvalent-po2026");
    expect(defaultPo(family, "WS 2024/25", "2031-04-01")).toBe("bsc-psychologie-polyvalent-po2026");
  });

  it("move M.Sc. students of the PO 2021 to the PO 2024 after 31.03.2028", () => {
    const family = familyOf("msc-psychologie-po2021");
    if (!family) throw new Error("no family");
    expect(defaultPo(family, "WS 2023/24", today)).toBe("msc-psychologie-po2021");
    expect(defaultPo(family, "WS 2023/24", "2028-04-01")).toBe("msc-psychologie-po2024");
  });
});

describe("Psychologie's exam rules", () => {
  it("follow the BRPO or MRPO 2021 with the Klausuren page's certificate by the third calendar day", () => {
    for (const catalog of [b21, b26, p21, p26])
      expect(examProcedureOf(catalog.id)?.id, catalog.id).toBe("brpo2021-psychologie");
    for (const catalog of [m21, m24, klipp])
      expect(examProcedureOf(catalog.id)?.id, catalog.id).toBe("mrpo2021-psychologie");
    expect(examProcedureOf(b26.id)?.illness.certificate).toMatchObject({ calendarDays: 3 });
  });
});

describe("Psychologie's thesis topic round", () => {
  it("is November of the 5th study semester as a month, never a projected day", () => {
    for (const catalog of [b21, b26, p21, p26]) {
      const data = studyData({ catalog, profile: profile({ studyStart: "WS 2026/27", track: "standard" }) });
      const round = studyProgress(data, "2026-12-12").milestones.find((m) => m.kind === "thesisAllocation");
      expect(round, catalog.id).toMatchObject({ date: "2028-11-01", studySemester: 5, months: [11] });
    }
  });
});
