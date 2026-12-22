import { describe, expect, it } from "vitest";
import { composedCatalog } from "../catalog/compose";
import { catalogOf } from "../catalog/degree";
import { KRPO_2021 } from "../catalog/frames/krpo2021";
import { bundledCatalog } from "../catalog/registry";
import type { ProgrammeCatalog, TrackRules } from "../rules/types";
import { moduleProcedureOf, partProcedures, thesisRulesOf } from "./partRules";
import { examProcedureOf, studyRulesOf } from "./registry";

// An invented degree of two bundled programmes under different general parts (BRPO 2021 and the M.Sc. Physik's MRPO), as a KRPO
// Hauptfach beside a Nebenfach under an older Fachbereich's AT would be: the composed id gives the first part's for all.
const ecoba = bundledCatalog("ecoba-po2023");
const physik = bundledCatalog("msc-physik-po2025");
const degree = (thesis: string): ProgrammeCatalog => ({
  ...ecoba,
  id: "krpo2021:ecoba-po2023+msc-physik-po2025",
  rules: { ...ecoba.rules, economics: { ...(ecoba.rules.economics as TrackRules), thesis } },
  composition: {
    frame: "krpo2021",
    parts: [
      { id: ecoba.id, role: "major", name: "EcoBA", department: "wiwi" },
      { id: physik.id, role: "minor", name: "Physik", department: "physik" },
    ],
    missing: [],
  },
});

describe("a degree made of parts: each module and the thesis follow their own part's rules", () => {
  it("gives a module the exam rules of its part's general part, not the first part's", () => {
    const both = degree("BA302");
    expect(examProcedureOf(both.id)?.id).toBe("brpo2021");
    expect(moduleProcedureOf(both, "B110")?.id).toBe("brpo2021");
    expect(moduleProcedureOf(both, "FSMA")?.id).toBe("mrpo2021-physik-msc");
    // An exam without a module, or a module no part lists, keeps the degree's.
    expect(moduleProcedureOf(both, null)?.id).toBe("brpo2021");
    expect(moduleProcedureOf(both, "XYZ999")?.id).toBe("brpo2021");
  });

  it("skips a part the app has no catalog for and still finds a later part's rules", () => {
    // An invented first part, then the Physik one: the unknown part lists nothing, it doesn't stop the lookup.
    const both = degree("PHY-MA");
    const unknownFirst: ProgrammeCatalog = {
      ...both,
      composition: {
        ...both.composition!,
        parts: [
          { id: "invented-part", role: "major", name: "Erfunden", department: "test" },
          both.composition!.parts[1]!,
        ],
      },
    };
    expect(moduleProcedureOf(unknownFirst, "FSMA")?.id).toBe("mrpo2021-physik-msc");
    expect(moduleProcedureOf(unknownFirst, "XYZ999")?.id).toBe("brpo2021");
    expect(thesisRulesOf(unknownFirst, "economics")).toEqual(studyRulesOf(physik.id)?.thesis);
  });

  it("gives the thesis the admission of the part that holds it", () => {
    expect(thesisRulesOf(degree("BA302"), "economics")).toEqual(studyRulesOf(ecoba.id)?.thesis);
    expect(thesisRulesOf(degree("PHY-MA"), "economics")).toEqual(studyRulesOf(physik.id)?.thesis);
    expect(thesisRulesOf(degree("PHY-MA"), "economics")).not.toEqual(studyRulesOf(ecoba.id)?.thesis);
  });

  it("gives no thesis admission where the thesis sits in a part the degree lacks, never the first part's", () => {
    // A B.Ed. whose second subject isn't chosen yet, the Bachelorarbeit written there.
    const bed = catalogOf({ programme: "bed-wiwi-po2015", parts: ["bed-wiwi-po2015"] });
    expect(studyRulesOf("bed-wiwi-po2015")?.thesis).not.toBeNull();
    expect(thesisRulesOf(bed, "withoutThesis")).toBeNull();
    expect(thesisRulesOf(bed, "withThesis")).toEqual(studyRulesOf("bed-wiwi-po2015")?.thesis);
  });

  it("lists each distinct general part with the parts under it, for the Prüfungsregeln card", () => {
    expect(partProcedures(degree("BA302")).map(({ procedure, parts }) => [procedure.id, parts])).toEqual([
      ["brpo2021", ["EcoBA"]],
      ["mrpo2021-physik-msc", ["Physik"]],
    ]);
  });

  it("gives one general part, without names, where every part shares it", () => {
    const shared = degree("BA302");
    const same = {
      ...shared,
      composition: {
        ...shared.composition!,
        parts: [
          shared.composition!.parts[0]!,
          { ...shared.composition!.parts[0]!, role: "minor" as const, name: "EcoBA NF" },
        ],
      },
    };
    expect(partProcedures(same)).toEqual([{ procedure: examProcedureOf(ecoba.id), parts: [] }]);
  });

  it("states the KRPO Gesamtnote's CP weights as § 35 (2) with § 2 (3) give them, not as a guess", () => {
    const grade = studyRulesOf(degree("BA302").id)?.grade;
    expect(grade?.wording).toContain("99 : 60");
    expect(grade?.unconfirmed).toBeUndefined();
  });

  it("leaves a single programme's rules as they are", () => {
    expect(partProcedures(physik)).toEqual([{ procedure: examProcedureOf(physik.id), parts: [] }]);
    expect(moduleProcedureOf(physik, "FSMA")).toBe(examProcedureOf(physik.id));
    expect(thesisRulesOf(ecoba, "economics")).toBe(studyRulesOf(ecoba.id)?.thesis);
  });

  it("caps a KRPO degree's Zusatzleistungen as each part's own together, in Studium › Regeln as in the ECTS bar", () => {
    // KRPO 2021 § 2 Abs. 5 S. 1: each Teilstudiengang up to what its own Besonderer Teil allows (EcoBA 30, Nebenfach BWL 15).
    const major = {
      ...ecoba,
      part: { frame: "krpo2021", role: "major" as const, subject: "wiwi", name: "EcoBA", sources: [] },
    };
    const catalog = composedCatalog(KRPO_2021, [major, bundledCatalog("nf-bwl-po2023")], []);
    const additional = studyRulesOf(catalog.id)?.additional;
    expect(additional?.maxEcts).toBe(45);
    for (const track of catalog.tracks)
      expect(catalog.rules[track.id]?.additionalMaxEcts, track.id).toBe(additional?.maxEcts);
    expect(additional?.sources).toEqual([
      ...(studyRulesOf(ecoba.id)?.additional?.sources ?? []),
      ...(studyRulesOf("nf-bwl-po2023")?.additional?.sources ?? []),
    ]);
  });

  it("reads part ownership from composition.parts[].modules for synthetic/non-bundled catalogs", () => {
    // Synthetic modules not in any bundled catalog JSON: partOf reads `part.modules` recorded by composedCatalog.
    const synMajor: ProgrammeCatalog = {
      ...ecoba,
      part: { frame: "krpo2021", role: "major", subject: "wiwi", name: "EcoBA", sources: [] },
      modules: [...ecoba.modules, { ...ecoba.modules[0]!, code: "SYN-HF" }],
    };
    const synMinor: ProgrammeCatalog = {
      ...physik,
      part: { frame: "krpo2021", role: "minor", subject: "physik", name: "Physik", sources: [] },
      modules: [...physik.modules, { ...physik.modules[0]!, code: "SYN-NF" }],
      rules: Object.fromEntries(
        Object.entries(physik.rules).map(([trackId, { thesis: _thesis, ...withoutThesis }]) => [
          trackId,
          withoutThesis,
        ]),
      ),
    };
    const composed = composedCatalog(KRPO_2021, [synMajor, synMinor], []);
    expect(moduleProcedureOf(composed, "SYN-HF")?.id).toBe("brpo2021");
    expect(moduleProcedureOf(composed, "SYN-NF")?.id).toBe("mrpo2021-physik-msc");
    // Thesis rules resolve through `part.modules` even when the thesis module code is synthetic.
    const withSynThesis: ProgrammeCatalog = {
      ...composed,
      rules: Object.fromEntries(
        Object.entries(composed.rules).map(([trackId, r]) => [trackId, { ...r, thesis: "SYN-NF" }]),
      ),
    };
    expect(thesisRulesOf(withSynThesis, withSynThesis.undecidedTrack)).toEqual(studyRulesOf(physik.id)?.thesis);
  });
});
