import { describe, expect, it } from "vitest";
import { trackRules } from "../rules/track";
import type { ModuleFacts, ProgrammeCatalog, TrackId } from "../rules/types";
import { catalog } from "../testFixtures";
import { parseCatalog } from "./load";
import { catalogModuleInText, chosenTrack, forTrack, moduleShortCode } from "./lookup";
import { bundledCatalog, PROGRAMMES } from "./registry";

const TRACKS: readonly TrackId[] = ["economics", "ba", "none"];

describe("bundled catalogs and parseCatalog", () => {
  it("validates every bundled programme catalog and its ECTS/model-plan totals", () => {
    for (const { id } of PROGRAMMES) {
      const c = bundledCatalog(id);
      expect(parseCatalog(c).kind, id).toBe("ok");
      expect(new Set(c.modules.map((m) => m.code)).size, id).toBe(c.modules.length);
    }
    for (const track of TRACKS) {
      const rules = forTrack(catalog.rules, track);
      expect(rules.blocks.reduce((sum, b) => sum + b.ects.max, 0)).toBe(180);
      expect(rules.modelPlan.reduce((sum, e) => sum + e.ects, 0)).toBe(180);
      expect(rules.orientation).toMatchObject({ requiredEcts: 24, deadlineStudySemester: 4 });
    }
  });

  it("falls back to undecidedTrack while track is open or from another programme", () => {
    expect(chosenTrack(catalog, "ba")).toBe("ba");
    expect(chosenTrack(catalog, "open")).toBeNull();
    expect(chosenTrack(catalog, "doubleDegree")).toBeNull();
    expect(trackRules(catalog, "doubleDegree")).toBe(forTrack(catalog.rules, "none"));
  });

  it("rejects unknown areas, duplicate module codes, mismatched track rules, and bad schema", () => {
    const unknownArea = { ...catalog, modules: catalog.modules.map((m) => (m.code === "E313" ? { ...m, areas: ["nowhere"] } : m)) };
    expect(parseCatalog(unknownArea)).toEqual({ kind: "invalid", issues: ["E313: unknown area nowhere"] });
    expect(parseCatalog({ ...catalog, modules: [...catalog.modules, catalog.modules[0]] })).toEqual({ kind: "invalid", issues: ["duplicate module code"] });
    const { none: _none, ...withoutNone } = catalog.rules;
    expect(parseCatalog({ ...catalog, rules: withoutNone })).toEqual({ kind: "invalid", issues: ["rules don't match the tracks"] });
    expect(parseCatalog(null).kind).toBe("invalid");
  });
});

describe("catalogModuleInText", () => {
  const facts = (code: string): ModuleFacts => ({
    code, title: "Modul", titleEn: "Module", ects: 6, graded: true, areas: [], recommendedSemester: 1, offered: ["winter"], languages: ["de"],
    assessment: "Klausur", countsTowardDegree: true,
  });
  // An invented programme of another department whose handbook prints generic codes, two of them under the catalog's prefix.
  const other: ProgrammeCatalog = { ...catalog, id: "ma-test-po2026", department: "test", codePrefix: "MEW-", modules: ["MEW-MA-01", "MEW-MA-10", "OC1"].map(facts) };

  it("reads Wirtschaftswissenschaft's titles as before: their first code decides", () => {
    expect(catalogModuleInText(catalog, "Klausur B110 (WS 2026/27)")?.code).toBe("B110");
    expect(catalogModuleInText(catalog, "B180-1 Jahresabschluss")?.code).toBe("B180");
    expect(catalogModuleInText(catalog, "S110 Übung zu B110")?.code).toBe("S110");
    expect(catalogModuleInText(catalog, "Tutorium Gruppe 2")).toBeNull();
    expect(catalogModuleInText(catalog, "Übung OC1 (Gruppe 2)")).toBeNull();
  });

  it("lets the first code the student's catalog has decide: one it lacks, a room or a cross-listing, hides no later one", () => {
    // A room number has a WiWi code's form.
    expect(catalogModuleInText(other, "OC1 Organische Chemie (Raum C102)")?.code).toBe("OC1");
    expect(catalogModuleInText(other, "Hörsaal H101: Übung OC1")?.code).toBe("OC1");
    // A course cross-listed with another programme's module.
    expect(catalogModuleInText(other, "B110 / MA-01 Medientheorie")?.code).toBe("MEW-MA-01");
    expect(catalogModuleInText(catalog, "QDS-ML3 / B110 Daten")?.code).toBe("B110");
    const qds = bundledCatalog("msc-quantitative-data-science-methods-po2023");
    expect(catalogModuleInText(qds, "B110 / QDS-ML3 Machine Learning")?.code).toBe("QDS-ML3");
    expect(catalogModuleInText(qds, "ML-4102 / QDS-ML3 Machine Learning")?.code).toBe("QDS-ML3");
    expect(catalogModuleInText(bundledCatalog("msc-machine-learning-po2021"), "ML-4102 / QDS-ML3 Machine Learning")?.code).toBe("ML-4102");
    // An Alma title naming a Computerlinguistik module before a WiWi one, for each side's student.
    expect(catalogModuleInText(catalog, "ISCL-BA-03 / B110 Einführung")?.code).toBe("B110");
    const cl: ProgrammeCatalog = { ...catalog, id: "ba-test-po2026", department: "test", modules: ["ISCL-BA-03", "ASW-BA-01"].map(facts) };
    expect(catalogModuleInText(cl, "B110 / ISCL-BA-03 Einführung")?.code).toBe("ISCL-BA-03");
    // A PO 2021 Psychologie student's own PSYDIAG inside the PO 2026's BPSY-PSYDIAG is that other module.
    expect(catalogModuleInText(bundledCatalog("bsc-psychologie-po2021"), "BPSY-PSYDIAG Diagnostik")).toBeNull();
    expect(catalogModuleInText(bundledCatalog("bsc-psychologie-po2026"), "PSYDIAG Diagnostik")?.code).toBe("BPSY-PSYDIAG");
    // The student's code comes first.
    expect(catalogModuleInText(qds, "QDS-ML3 / B110 Machine Learning")?.code).toBe("QDS-ML3");
    expect(catalogModuleInText(other, "OC1 mit Übung B110")?.code).toBe("OC1");
    expect(catalogModuleInText(catalog, "B110 / QDS-ML3 Daten")?.code).toBe("B110");
  });

  it("never takes an own code inside another module's distinctive code", () => {
    expect(catalogModuleInText(other, "BCH-M-OC1 Praktikum")).toBeNull();
    expect(catalogModuleInText(other, "BCH-M-OC1 Praktikum, danach OC1")?.code).toBe("OC1");
  });

  it("finds the catalog's own generic codes, and a prefixed code as its handbook prints it, as whole words", () => {
    expect(catalogModuleInText(other, "Übung OC1 (Gruppe 2)")?.code).toBe("OC1");
    expect(catalogModuleInText(other, "MA-01 Medientheorie")?.code).toBe("MEW-MA-01");
    expect(catalogModuleInText(other, "Kolloquium MEW-MA-10")?.code).toBe("MEW-MA-10");
    expect(catalogModuleInText(other, "MA-010 und TOC1")).toBeNull();
  });

  it("takes an own code only as a word of its own: an umlaut or a lowercase letter beside it makes it part of another word", () => {
    expect(catalogModuleInText(other, "ÜOC1 Übersicht")).toBeNull();
    expect(catalogModuleInText(other, "OC1a Vertiefung")).toBeNull();
    expect(catalogModuleInText(other, "Seminar MA-01ä")).toBeNull();
    expect(catalogModuleInText(other, "OC1-Übung, Gruppe 2")?.code).toBe("OC1");
    expect(catalogModuleInText(other, "Folien (MA-01)")?.code).toBe("MEW-MA-01");
  });

  it("finds every bundled catalog's prefixed module by its printed code, but a single letter's and BA's and MA's", () => {
    const generic = /^(?:\p{L}|BA|MA)$/u;
    const checked: string[] = [];
    for (const { id } of PROGRAMMES) {
      const c = bundledCatalog(id);
      const prefix = c.codePrefix;
      if (!prefix) continue;
      for (const { code } of c.modules) {
        const printed = code.startsWith(prefix) ? code.slice(prefix.length) : "";
        if (!printed || c.modules.some((m) => m.code === printed)) continue;
        const found = catalogModuleInText(c, `Übung ${printed} (WS 2026/27)`)?.code ?? null;
        expect(found, `${id} ${printed}`).toBe(generic.test(printed) ? null : code);
        checked.push(printed);
      }
    }
    expect(checked).toEqual(expect.arrayContaining(["AC1", "TC", "SK", "AL", "OP", "PGK3", "FINAL", "M 1", "MA-MuSa-01", "M13", "P", "BA", "MA"]));
  });
});

describe("moduleShortCode", () => {
  const facts = (code: string): ModuleFacts => ({ ...catalog.modules[0]!, code });
  const invented = (codes: readonly string[], codePrefix?: string): ProgrammeCatalog => ({
    ...catalog, id: "ma-test-po2026", department: "test", ...(codePrefix ? { codePrefix } : {}), modules: codes.map(facts),
  });

  it("drops the catalog's prefix, or the prefix all its codes share, where the rest names one module and starts with a letter", () => {
    const short = (id: string, code: string) => moduleShortCode(bundledCatalog(id), code);
    expect(["QDS-EC1a", "QDS-FO10", "QDS-MT"].map((code) => short("msc-quantitative-data-science-methods-po2023", code))).toEqual(["EC1a", "FO10", "MT"]);
    expect(short("ma-peace-research-and-international-relations-po2024", "PIR-M13")).toBe("M13");
    expect(short("ma-empirische-kulturwissenschaft-po2024", "EKW-MA-MuSa-01")).toBe("MA-MuSa-01");
    expect(short("bsc-chemie-po2025", "CHE-TC")).toBe("TC");
    expect(short("bsc-biologie-po2024", "Bio-BMZ")).toBe("BMZ");
    // A number alone reads as a group's or a room's.
    expect(short("ba-erziehungswissenschaft-po2018", "EWSA-7a")).toBe("EWSA-7a");
    expect(short("msc-biodiversity-ecology-and-evolution-po2024", "BEE-009")).toBe("BEE-009");
    // Wirtschaftswissenschaft's codes have no such prefix.
    for (const code of ["B180", "SQ100", "E371A", "CM5_02"]) expect(moduleShortCode(catalog, code), code).toBe(code);
  });

  it("keeps the whole code where the rest would name another module too, or where the codes share no prefix", () => {
    // Two programmes' modules side by side: B.A. Computerlinguistik prints ISCL-BA-01 … and ASW-BA-01 …, which would both read
    // "BA-01"; the Informatik Masters' BIO-, INFO- and ML-4210, and BIO- and MEDZ-4110, would read "4210" and "4110".
    const cl = invented(["ISCL-BA-01", "ISCL-BA-02", "ASW-BA-01", "ASW-BA-02"]);
    expect(cl.modules.map((m) => moduleShortCode(cl, m.code))).toEqual(["ISCL-BA-01", "ISCL-BA-02", "ASW-BA-01", "ASW-BA-02"]);
    const masters = invented(["BIO-4210", "INFO-4210", "ML-4210"]);
    expect(masters.modules.map((m) => moduleShortCode(masters, m.code))).toEqual(["BIO-4210", "INFO-4210", "ML-4210"]);
    const informatik = bundledCatalog("msc-informatik-po2021");
    expect(["BIO-4210", "INFO-4210", "ML-4210", "INFO-4110"].map((code) => moduleShortCode(informatik, code))).toEqual(["BIO-4210", "INFO-4210", "ML-4210", "INFO-4110"]);
    expect(["BIO-4110", "MEDZ-4110"].map((code) => moduleShortCode(informatik, code))).toEqual(["BIO-4110", "MEDZ-4110"]);
    // Beside them, a programme whose codes all share one prefix still shortens.
    expect(moduleShortCode(bundledCatalog("msc-quantitative-data-science-methods-po2023"), "QDS-EC1a")).toBe("EC1a");
    expect(moduleShortCode(bundledCatalog("bsc-psychologie-po2026"), "BPSY-PSYDIAG")).toBe("PSYDIAG");
    expect(moduleShortCode(invented(["GEO 21-1", "GEO 22-1"]), "GEO 21-1")).toBe("GEO 21-1");
    // The rest is another module's code, or another prefixed code's rest.
    const clash = invented(["X-AB1", "AB1", "X-CD2"], "X-");
    expect(["X-AB1", "X-CD2"].map((code) => moduleShortCode(clash, code))).toEqual(["X-AB1", "CD2"]);
  });
});
