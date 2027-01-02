import { bundledCatalog, catalogOf, type ProgrammeCatalog } from "@studium-autopilot/core";
import { describe, expect, it } from "vitest";
import { gradeWeightPart, regulationLine } from "./regulationLine";

// The line as read: no-break spaces as spaces.
const plain = (text: string | null) => text?.split(String.fromCharCode(0xa0)).join(" ") ?? null;
const lineOf = (catalog: ProgrammeCatalog, code: string, track: string) => {
  const module = catalog.modules.find((m) => m.code === code);
  if (!module) throw new Error(`No module ${code} in ${catalog.id}`);
  return plain(regulationLine(catalog, module, undefined, track));
};

describe("gradeWeightPart", () => {
  it("gives a share as a percentage of the Gesamtnote", () => {
    expect(plain(gradeWeightPart(0.66, "share"))).toBe("66 % der Gesamtnote");
    expect(plain(gradeWeightPart(0.34, undefined))).toBe("34 % der Gesamtnote");
  });

  it("says what a factor does, and nothing at factor 1", () => {
    expect(gradeWeightPart(2, "factor")).toBe("zählt doppelt in der Gesamtnote");
    expect(gradeWeightPart(0.5, "factor")).toBe("zählt halb in der Gesamtnote");
    expect(gradeWeightPart(3, "factor")).toBe("zählt dreifach in der Gesamtnote");
    expect(gradeWeightPart(1.5, "factor")).toBe("zählt 1,5-fach in der Gesamtnote");
    expect(gradeWeightPart(0.25, "factor")).toBe("zählt 0,25-fach in der Gesamtnote");
    expect(gradeWeightPart(1, "factor")).toBeNull();
  });
});

describe("regulationLine: the Gesamtnote's weight", () => {
  // Before the fix these read "200 % der Gesamtnote", "100 % der Gesamtnote" and "50 % der Gesamtnote".
  it("names the factor of a factor-weighted Master's thesis and leaves it out for its normal modules", () => {
    const cib = bundledCatalog("msc-cellular-and-immunological-biosciences-po2024");
    expect(lineOf(cib, "CIB-100", "standard")).toMatch(/zählt doppelt in der Gesamtnote$/);
    expect(lineOf(cib, "CIB-001", "standard")).not.toMatch(/Gesamtnote|%/);
  });

  it("says a half-weight module of B.Sc. Biologie counts half", () => {
    const bsc = bundledCatalog("bsc-biologie-po2024");
    expect(lineOf(bsc, "Bio-BCH", "standard")).toMatch(/zählt halb in der Gesamtnote$/);
    expect(lineOf(bsc, "Bio-BMZ", "standard")).not.toMatch(/Gesamtnote|%/);
  });

  it("keeps the share of a share-weighted catalog", () => {
    expect(lineOf(bundledCatalog("ecoba-po2023"), "BA302", "economics")).toMatch(/66 % der Gesamtnote$/);
  });

  it("names no share in a degree made of parts, where a group's weight is its share of one part's Fachnote", () => {
    // Before the fix both read "100 % der Gesamtnote": the subject's one group and the thesis's, each of weight 1.
    const bed = catalogOf({ programme: "bed-wiwi-po2015", parts: ["bed-wiwi-po2015"] });
    expect(lineOf(bed, "L100", "withThesis")).not.toMatch(/Gesamtnote|%/);
    expect(lineOf(bed, "L302", "withThesis")).not.toMatch(/Gesamtnote|%/);
  });

  it("shows the actual Fachnote share percentages on nf-rechtswissenschaft-po2020 instead of synthetic factors", () => {
    const jura = bundledCatalog("nf-rechtswissenschaft-po2020");
    expect(lineOf(jura, "JURNF-A", "civil")).toBe("Einführungsmodul · 10 % der Fachnote");
    expect(lineOf(jura, "JURNF-Z1", "civil")).toBe("Basismodul · 16 % der Fachnote");
    expect(lineOf(jura, "JURNF-Z2", "civil")).toBe("Aufbaumodul · 20 % der Fachnote");
    expect(lineOf(jura, "JURNF-Z3.1", "civil")).toBe("Wahlpflicht: großes Modul · 24 % der Fachnote");
    expect(lineOf(jura, "JURNF-Z4", "civil")).toBe("Vertiefungsmodul · 30 % der Fachnote");
    expect(lineOf(jura, "JURNF-St3.2", "criminal")).toBe("Wahlpflicht: kleines Modul · 14 % der Fachnote");
    expect(lineOf(jura, "JURNF-G", "public")).toBe("Ergänzungsmodul Grundlagen des Rechts · 8 % der Fachnote");
  });

  it("gives an exam its own share where every exam counts the same", () => {
    const magister = bundledCatalog("magister-theologiae-po2015");
    // 70 % over nineteen exams; the group's 70 % would read as the module's.
    expect(lineOf(magister, "MGP 2", "standard")).toMatch(/4 % der Gesamtnote$/);
    expect(lineOf(magister, "MVP 9", "standard")).toMatch(/20 % der Gesamtnote$/);
  });
});
