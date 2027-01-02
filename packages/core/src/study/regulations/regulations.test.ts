import { describe, expect, it } from "vitest";
import { bundledCatalog, PROGRAMMES } from "../catalog/registry";
import { GENERAL_PARTS } from "./generalParts";
import { atMed } from "./lehramtSources";
import { PROGRAMME_RULES } from "./programmes/index";
import { examProcedureOf, studyRulesOf } from "./registry";

describe("regulations", () => {
  it("covers every bundled programme and agrees with each catalog on maxStudySemesters, additionalMaxEcts, and grade decimals", () => {
    expect(PROGRAMME_RULES.map((r) => r.catalogId).sort()).toEqual(PROGRAMMES.map((p) => p.id).sort());
    expect(studyRulesOf("unknown-po2030")).toBeNull();
    for (const rules of PROGRAMME_RULES) {
      const catalog = bundledCatalog(rules.catalogId);
      expect(examProcedureOf(rules.catalogId), rules.catalogId).not.toBeNull();
      expect(rules.grade.decimals, rules.catalogId).toBe(catalog.grades.decimals);
      for (const [track, tr] of Object.entries(catalog.rules)) {
        expect(rules.allExamsBy?.studySemester ?? null, `${rules.catalogId} ${track}`).toBe(tr.maxStudySemesters);
        expect(rules.additional?.maxEcts ?? null, `${rules.catalogId} ${track}`).toBe(tr.additionalMaxEcts);
      }
    }
    for (const rules of PROGRAMME_RULES) {
      // Which PO a catalog is, with its source; a deadline after the first semester it applies to.
      expect(rules.po.sources.length, rules.catalogId).toBeGreaterThan(0);
      expect(rules.catalogId.endsWith(rules.po.name.replace(/\D/g, "")), rules.catalogId).toBe(true);
      if (rules.po.from !== null && rules.po.until !== null)
        expect(rules.po.until.slice(0, 4) >= rules.po.from.slice(3, 7), rules.catalogId).toBe(true);
    }
    expect(GENERAL_PARTS.find((p) => p.id === "bed2015")?.withdrawal).toMatchObject({
      writtenWorkingDays: 12,
      unconfirmed: true,
    });
    expect(examProcedureOf("msc-economics-po2023")?.withdrawal.unconfirmed).toBeUndefined();
  });

  it("cite the M.Ed. general part where it says what the rule says", () => {
    const rules = studyRulesOf("med-wirtschaftswissenschaft-po2018");
    // The Besonderer Teil's own thesis requirements are § 15 Nr. 5; Nr. 4 asks the Schulpraxissemester passed, for every subject.
    expect(rules?.thesis?.admission?.sources).toContainEqual(atMed("§ 15 Nr. 5"));
    expect(rules?.thesis?.admission?.sources).toContainEqual(atMed("§ 15 Nr. 4"));
    expect(rules?.thesis?.admission?.wording).toMatch(/Schulpraxissemester bestanden$/);
    // BT § 8 leaves the Fachnote's cut open; § 21 Abs. 2 S. 2 cuts only the Mastergesamtnote.
    expect(rules?.grade.cut).toBeNull();
    expect(rules?.grade.sources.map((source) => source.ref)).not.toContain("§ 21 Abs. 2 S. 2");
    // § 14 Abs. 3 stands on S. 812, § 18 Abs. 1 on S. 815.
    expect(GENERAL_PARTS.find((p) => p.id === "med2018")?.passing.sources).toEqual([atMed("§ 14 Abs. 3, § 18 Abs. 1")]);
    expect(atMed("§ 14 Abs. 3, § 18 Abs. 1").page).toBe("S. 812, 815");
  });

  it("carries verified 3-working-day certificate deadlines for Informatik and Biologie and leaves departments without one null", () => {
    const informatikIds = [
      "bsc-informatik-po2021",
      "bsc-bioinformatik-po2021",
      "bsc-medieninformatik-po2021",
      "bsc-medizininformatik-po2021",
      "bsc-kognitionswissenschaft-po2022",
      "msc-informatik-po2021",
      "msc-bioinformatik-po2021",
      "msc-kognitionswissenschaft-po2018",
      "msc-kognitionswissenschaft-po2022",
      "msc-machine-learning-po2021",
      "msc-medieninformatik-po2021",
      "msc-medizininformatik-po2021",
      "nf-informatik-po2021",
    ];
    for (const id of informatikIds) {
      const cert = examProcedureOf(id)?.illness.certificate;
      expect(cert, id).toMatchObject({ workingDays: 3 });
      expect(cert?.unconfirmed, id).toBeUndefined();
      expect(cert?.sources.length, id).toBeGreaterThan(0);
      expect(
        cert?.sources.every(
          (source) => source.url?.startsWith("https://uni-tuebingen.de/") && source.url.includes("/informatik/"),
        ),
        id,
      ).toBe(true);
    }

    const biologieIds = [
      "bsc-biologie-po2024",
      "msc-biodiversity-ecology-and-evolution-po2024",
      "msc-cellular-and-immunological-biosciences-po2024",
      "msc-microbiology-and-infection-biology-po2024",
      "bed-biologie-po2024",
      "bed-biologie-po2015",
      "med-biologie-po2024",
    ];
    for (const id of biologieIds) {
      const cert = examProcedureOf(id)?.illness.certificate;
      expect(cert, id).toMatchObject({ workingDays: 3 });
      expect(cert?.unconfirmed, id).toBeUndefined();
      expect(cert?.sources.length, id).toBeGreaterThan(0);
      expect(
        cert?.sources.every(
          (source) => source.url?.startsWith("https://uni-tuebingen.de/") && source.url.includes("/biologie/"),
        ),
        id,
      ).toBe(true);
    }

    expect(examProcedureOf("bed-biologie-po2024")?.withdrawal).toMatchObject({
      writtenWorkingDays: 12,
      oralWorkingDays: 4,
      unconfirmed: true,
    });
    expect(examProcedureOf("med-biologie-po2024")?.withdrawal).toMatchObject({
      writtenWorkingDays: 1,
      oralWorkingDays: 6,
    });

    for (const id of [
      "bsc-physik-po2022",
      "bsc-chemie-po2025",
      "hf-geschichtswissenschaft-po2024",
      "hf-allgemeine-rhetorik-po2026",
      "bed-wiwi-po2015",
    ]) {
      expect(examProcedureOf(id)?.illness.certificate, id).toBeNull();
    }
  });
});
