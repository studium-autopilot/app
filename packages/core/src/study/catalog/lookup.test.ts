import { describe, expect, it } from "vitest";
import type { ModuleFacts, ProgrammeCatalog } from "../rules/types";
import { catalog } from "../testFixtures";
import { catalogOf } from "./degree";
import { parseCatalog } from "./load";
import { catalogModuleInText, moduleShortCode, titleModuleCode } from "./lookup";
import { bundledCatalog, PROGRAMMES } from "./registry";

describe("catalogModuleInText", () => {
  const facts = (code: string): ModuleFacts => ({
    code,
    title: "Modul",
    titleEn: "Module",
    ects: 6,
    graded: true,
    areas: [],
    recommendedSemester: 1,
    offered: ["winter"],
    languages: ["de"],
    assessment: "Klausur",
    countsTowardDegree: true,
  });
  // An invented programme of another department whose handbook prints generic codes, two of them under the catalog's prefix.
  const other: ProgrammeCatalog = {
    ...catalog,
    id: "ma-test-po2026",
    department: "test",
    codePrefix: "MEW-",
    modules: ["MEW-MA-01", "MEW-MA-10", "OC1"].map(facts),
  };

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
    expect(
      catalogModuleInText(bundledCatalog("msc-machine-learning-po2021"), "ML-4102 / QDS-ML3 Machine Learning")?.code,
    ).toBe("ML-4102");
    // An Alma title naming a Computerlinguistik module before a WiWi one, for each side's student.
    expect(catalogModuleInText(catalog, "ISCL-BA-03 / B110 Einführung")?.code).toBe("B110");
    const cl: ProgrammeCatalog = {
      ...catalog,
      id: "ba-test-po2026",
      department: "test",
      modules: ["ISCL-BA-03", "ASW-BA-01"].map(facts),
    };
    expect(catalogModuleInText(cl, "B110 / ISCL-BA-03 Einführung")?.code).toBe("ISCL-BA-03");
    // A PO 2021 Psychologie student's own PSYDIAG inside the PO 2026's BPSY-PSYDIAG is that other module.
    expect(catalogModuleInText(bundledCatalog("bsc-psychologie-po2021"), "BPSY-PSYDIAG Diagnostik")).toBeNull();
    expect(catalogModuleInText(bundledCatalog("bsc-psychologie-po2026"), "PSYDIAG Diagnostik")?.code).toBe(
      "BPSY-PSYDIAG",
    );
    // The student's code comes first.
    expect(catalogModuleInText(qds, "QDS-ML3 / B110 Machine Learning")?.code).toBe("QDS-ML3");
    expect(catalogModuleInText(other, "OC1 mit Übung B110")?.code).toBe("OC1");
    expect(catalogModuleInText(catalog, "B110 / QDS-ML3 Daten")?.code).toBe("B110");
  });

  it("never takes an own code inside another module's distinctive code", () => {
    expect(catalogModuleInText(other, "BCH-M-OC1 Praktikum")).toBeNull();
    expect(catalogModuleInText(other, "BCH-M-OC1 Praktikum, danach OC1")?.code).toBe("OC1");
  });

  it("finds an own code that holds a distinctive code of another module whole, also where both end together", () => {
    // Invented after Physik PO 2025: the catalog writes TST-BLP101, the handbook's BLP101 has a WiWi code's form.
    const holding: ProgrammeCatalog = {
      ...catalog,
      id: "bed-test-po2026",
      department: "test",
      modules: ["TST-BLP101", "TST-BLP101-2", "B110"].map(facts),
    };
    expect(catalogModuleInText(holding, "TST-BLP101 Seminar")?.code).toBe("TST-BLP101");
    expect(catalogModuleInText(holding, "Seminar (TST-BLP101)")?.code).toBe("TST-BLP101");
    expect(catalogModuleInText(holding, "TST-BLP101-2 Praktikum")?.code).toBe("TST-BLP101-2");
    // The first code still decides, and the distinctive code alone is no own module.
    expect(catalogModuleInText(holding, "B110 / TST-BLP101 Seminar")?.code).toBe("B110");
    expect(catalogModuleInText(holding, "TST-BLP101 / B110 Seminar")?.code).toBe("TST-BLP101");
    expect(catalogModuleInText(holding, "BLP101 Seminar")).toBeNull();
    // A WiWi student's B110 inside another department's longer code is still found as before, and never by a longer own word.
    expect(catalogModuleInText(catalog, "XYZ-B110 Seminar")?.code).toBe("B110");
    expect(catalogModuleInText(holding, "XTST-BLP101 Seminar")).toBeNull();
  });

  it("finds the catalog's own generic codes, and a prefixed code as its handbook prints it, as whole words", () => {
    expect(catalogModuleInText(other, "Übung OC1 (Gruppe 2)")?.code).toBe("OC1");
    expect(catalogModuleInText(other, "MA-01 Medientheorie")?.code).toBe("MEW-MA-01");
    expect(catalogModuleInText(other, "Kolloquium MEW-MA-10")?.code).toBe("MEW-MA-10");
    expect(catalogModuleInText(other, "MA-010 und TOC1")).toBeNull();
  });

  it("takes an own code only as a word of its own: an umlaut (NFC or NFD) or a lowercase letter beside it makes it part of another word", () => {
    expect(catalogModuleInText(other, "ÜOC1 Übersicht")).toBeNull();
    expect(catalogModuleInText(other, "ÜOC1 Übersicht".normalize("NFD"))).toBeNull();
    expect(catalogModuleInText(other, "OC1a Vertiefung")).toBeNull();
    expect(catalogModuleInText(other, "Seminar MA-01ä")).toBeNull();
    expect(catalogModuleInText(other, "OC1-Übung, Gruppe 2")?.code).toBe("OC1");
    expect(catalogModuleInText(other, "Folien (MA-01)")?.code).toBe("MEW-MA-01");
  });

  it("finds every bundled catalog's prefixed module by its printed code, except single letters, bare numbers, generic words and mixed-case words without digits", () => {
    // "1.1" of MT20-1.1 in a title is an exercise's or a chapter's number.
    const generic = /^(?:\p{L}|[\d.]+|BA|MA|EIN|VOR|Kritik)$/u;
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
    expect(checked).toEqual(
      expect.arrayContaining([
        "AC1",
        "TC",
        "SK",
        "AL",
        "OP",
        "PGK3",
        "FINAL",
        "M 1",
        "MA-MuSa-01",
        "M13",
        "P",
        "BA",
        "MA",
        "Kritik",
        "EIN",
        "VOR",
      ]),
    );
  });

  it("leaves colliding printed codes across composed parts and ordinary words like Kritik to their full codes", () => {
    // B.Ed. Evangelische Theologie (EVTH-M1/M2) + B.Ed. Politikwissenschaft (POL-M1/M2): M1 and M2 belong to both parts.
    const bed = catalogOf({
      programme: "bed-evangelische-theologie-po2015",
      parts: ["bed-evangelische-theologie-po2015", "bed-politikwissenschaft-po2024"],
    });
    expect(catalogModuleInText(bed, "M1 Einführung in die Politikwissenschaft")).toBeNull();
    expect(catalogModuleInText(bed, "M2 Seminar")).toBeNull();
    expect(catalogModuleInText(bed, "EVTH-M1 Einführung")?.code).toBe("EVTH-M1");
    expect(catalogModuleInText(bed, "POL-M1 Einführung")?.code).toBe("POL-M1");
    expect(catalogModuleInText(bed, "M3 Comparative Politics")?.code).toBe("POL-M3");
    // Hauptfach Ethnologie (ETH-Kritik, ETH-EIN, ETH-VOR) + Nebenfach Philosophie: ordinary German words never hijack titles.
    const ethPhil = catalogOf({
      programme: "hf-ethnologie-po2020",
      parts: ["hf-ethnologie-po2020", "nf-philosophie-po2021"],
    });
    expect(catalogModuleInText(ethPhil, "Kritik der reinen Vernunft (PHIL-BA 05)")?.code).toBe("PHIL-BA 05");
    expect(catalogModuleInText(ethPhil, "EIN Seminar VOR der Klausur")).toBeNull();
    expect(catalogModuleInText(ethPhil, "ETH-Kritik Seminar")?.code).toBe("ETH-Kritik");
    // Exact full prefixed inText:false code ending in a WiWi-shaped code.
    const physik = { ...catalog, id: "bed-physik-test", department: "physik", modules: ["PHY-B110"].map(facts) };
    expect(catalogModuleInText(physik, "PHY-B110 Experimentalphysik")?.code).toBe("PHY-B110");
  });

  it("finds an older PO's module whose code the current PO prints for another module, alone and as any part of a degree", () => {
    // Invented after Soziologie: PO 2018 writes SOZ18-So-B1 where PO 2023 prints So-B1 for another module; So-B2 is one module.
    const po2018 = ["SOZ18-So-B1", "SOZ18-So-B4.2", "So-B2"];
    const old: ProgrammeCatalog = {
      ...catalog,
      id: "hf-test-po2018",
      department: "test",
      codePrefix: "SOZ18-",
      modules: po2018.map(facts),
    };
    const current: ProgrammeCatalog = {
      ...catalog,
      id: "hf-test-po2023",
      department: "test",
      modules: ["So-B1", "So-B2"].map(facts),
    };
    const part = (id: string, codePrefix?: string) => ({
      id,
      role: "major" as const,
      name: id,
      department: "test",
      ...(codePrefix ? { codePrefix } : {}),
    });
    const degree = (first: string, firstPrefix?: string, second?: string, secondPrefix?: string): ProgrammeCatalog => ({
      ...catalog,
      id: `krpo2021:${first}+${second ?? ""}`,
      department: "test",
      ...(firstPrefix ? { codePrefix: firstPrefix } : {}),
      modules: [...po2018, "B110"].map(facts),
      composition: {
        frame: "krpo2021",
        parts: [part(first, firstPrefix), ...(second ? [part(second, secondPrefix)] : [])],
        missing: [],
      },
    });
    const title = "So-B1 Einführung in die Soziologie (Vorlesung)";
    for (const c of [
      old,
      degree("hf-test-po2018", "SOZ18-", "nf-bwl-po2023"),
      degree("hf-bwl-po2023", undefined, "nf-test-po2018", "SOZ18-"),
    ]) {
      expect(catalogModuleInText(c, title)?.code, c.id).toBe("SOZ18-So-B1");
      expect(titleModuleCode(c, title), c.id).toBe("SOZ18-So-B1");
      expect(catalogModuleInText(c, "Seminar zu So-B4.2, Gruppe 1")?.code, c.id).toBe("SOZ18-So-B4.2");
      expect(catalogModuleInText(c, "So-B2 Methoden")?.code, c.id).toBe("So-B2");
      // A WiWi code the catalog lacks hides no later printed code; one it has comes first; another department's or WiWi's
      // code never lands on the prefixed module.
      expect(catalogModuleInText(c, "B120 / So-B1 Einführung")?.code, c.id).toBe("SOZ18-So-B1");
      expect(catalogModuleInText(c, "B110 Einführung in die Soziologie")?.code, c.id).toBe(
        c === old ? undefined : "B110",
      );
      expect(catalogModuleInText(c, "Klausur B120 Einführung in die Soziologie"), c.id).toBeNull();
      expect(titleModuleCode(c, "Klausur B120 Einführung in die Soziologie"), c.id).toBe("B120");
      expect(catalogModuleInText(c, "PSo-B1 Vorlesung"), c.id).toBeNull();
      expect(moduleShortCode(c, "SOZ18-So-B1"), c.id).toBe("So-B1");
    }
    expect(catalogModuleInText(current, title)?.code).toBe("So-B1");
    // The loader takes a prefix with the PO's year, but only after a letter.
    expect(parseCatalog({ ...catalog, codePrefix: "SOZ18-" }).kind).toBe("ok");
    expect(parseCatalog({ ...catalog, codePrefix: "18SOZ-" }).kind).toBe("invalid");
  });
});

describe("moduleShortCode", () => {
  const facts = (code: string): ModuleFacts => ({ ...catalog.modules[0]!, code });
  const invented = (codes: readonly string[], codePrefix?: string): ProgrammeCatalog => ({
    ...catalog,
    id: "ma-test-po2026",
    department: "test",
    ...(codePrefix ? { codePrefix } : {}),
    modules: codes.map(facts),
  });

  it("drops the catalog's prefix, or the prefix all its codes share, where the rest names one module and starts with a letter", () => {
    const short = (id: string, code: string) => moduleShortCode(bundledCatalog(id), code);
    expect(
      ["QDS-EC1a", "QDS-FO10", "QDS-MT"].map((code) => short("msc-quantitative-data-science-methods-po2023", code)),
    ).toEqual(["EC1a", "FO10", "MT"]);
    expect(short("ma-peace-research-and-international-relations-po2024", "PIR-M13")).toBe("M13");
    expect(short("ma-empirische-kulturwissenschaft-po2024", "EKW-MA-MuSa-01")).toBe("MA-MuSa-01");
    expect(short("bsc-chemie-po2025", "CHE-TC")).toBe("TC");
    expect(short("bsc-biologie-po2024", "Bio-BMZ")).toBe("BMZ");
    // Longest common dash-terminated prefix whose remainders still start with a letter: BCH-M- drops both segments, GER- keeps BA-01.
    expect(
      ["BCH-M-ABC", "BCH-M-EC-BCH", "BCH-M-LABTUE"].map((code) => short("msc-advanced-biochemistry-po2026", code)),
    ).toEqual(["ABC", "EC-BCH", "LABTUE"]);
    expect(short("hf-germanistik-po2022", "GER-BA-01")).toBe("BA-01");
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
    expect(cl.modules.map((m) => moduleShortCode(cl, m.code))).toEqual([
      "ISCL-BA-01",
      "ISCL-BA-02",
      "ASW-BA-01",
      "ASW-BA-02",
    ]);
    const masters = invented(["BIO-4210", "INFO-4210", "ML-4210"]);
    expect(masters.modules.map((m) => moduleShortCode(masters, m.code))).toEqual(["BIO-4210", "INFO-4210", "ML-4210"]);
    const informatik = bundledCatalog("msc-informatik-po2021");
    expect(["BIO-4210", "INFO-4210", "ML-4210", "INFO-4110"].map((code) => moduleShortCode(informatik, code))).toEqual([
      "BIO-4210",
      "INFO-4210",
      "ML-4210",
      "INFO-4110",
    ]);
    expect(["BIO-4110", "MEDZ-4110"].map((code) => moduleShortCode(informatik, code))).toEqual([
      "BIO-4110",
      "MEDZ-4110",
    ]);
    // Beside them, a programme whose codes all share one prefix still shortens.
    expect(moduleShortCode(bundledCatalog("msc-quantitative-data-science-methods-po2023"), "QDS-EC1a")).toBe("EC1a");
    expect(moduleShortCode(bundledCatalog("bsc-psychologie-po2026"), "BPSY-PSYDIAG")).toBe("PSYDIAG");
    expect(moduleShortCode(invented(["GEO 21-1", "GEO 22-1"]), "GEO 21-1")).toBe("GEO 21-1");
    // The rest is another module's code, or another prefixed code's rest.
    const clash = invented(["X-AB1", "AB1", "X-CD2"], "X-");
    expect(["X-AB1", "X-CD2"].map((code) => moduleShortCode(clash, code))).toEqual(["X-AB1", "CD2"]);
  });
});
