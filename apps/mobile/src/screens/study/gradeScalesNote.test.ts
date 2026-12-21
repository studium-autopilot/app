import { bundledCatalog, catalogOf, frameOf, type ProgrammeCatalog } from "@studium-autopilot/core";
import { describe, expect, it } from "vitest";
import { noGesamtnoteBasis, noGesamtnoteRule } from "./gradeScalesNote";

// No bundled degree has a part in Punkten here, so the B.Ed.'s subject part is put on points as `compose` marks one.
const BED = "bed-wiwi-po2015";
const bed = catalogOf({ programme: BED, parts: [BED] });
const onPoints = (catalog: ProgrammeCatalog): ProgrammeCatalog => ({
  ...catalog,
  composition: {
    ...catalog.composition!,
    parts: catalog.composition!.parts.map((part, index) =>
      index === 0
        ? {
            ...part,
            scale: {
              grades: { kind: "points", max: 18, passedFrom: 4, decimals: 2, toGrade: [{ from: 0, grade: 5 }] },
              modules: ["L100"],
            },
          }
        : part,
    ),
  },
});

describe("why a degree with a Fachnote in Punkten has no Gesamtnote", () => {
  it("rests on the frame's grade rule, whose main source it names", () => {
    const frame = frameOf(bed.composition!.frame)?.grade;
    expect(frame?.sources.length).toBeGreaterThan(0);
    const rule = noGesamtnoteRule(onPoints(bed));
    expect(rule.sources).toHaveLength(1);
    expect(frame?.sources).toContainEqual(rule.sources[0]);
    // Citations keep their parts together with no-break spaces (`tie`).
    expect(noGesamtnoteBasis(onPoints(bed))?.replace(/\u00a0/g, " ")).toBe("laut § 21 Abs. 2 S. 1 AT B.Ed. 2015");
  });

  it("names the KRPO's rule and where the AT Nebenfach Rechtswissenschaft leaves the Gesamtnote", () => {
    // Only what the note reads: the frame and the parts with their scales.
    const points = bundledCatalog("nf-rechtswissenschaft-po2020").grades;
    const degree = {
      ...bed,
      composition: {
        frame: "krpo2021",
        parts: [
          { id: "hf-erfunden", role: "major", name: "Erfunden", department: null },
          {
            id: "nf-rechtswissenschaft-po2020",
            role: "minor",
            name: "Rechtswissenschaft",
            department: null,
            scale: { grades: points, modules: [] },
          },
        ],
        missing: [],
      },
    } as ProgrammeCatalog;
    expect(noGesamtnoteBasis(degree)?.replace(/\u00a0/g, " ")).toBe(
      "laut § 35 Abs. 2 S. 1 und 2 KRPO 2021, § 23 Abs. 1 S. 2 AT Nebenfach Rechtswissenschaft 2020, § 18 Abs. 5 AT Nebenfach Rechtswissenschaft 2020",
    );
  });

  it("names nothing for a catalog that isn't a degree", () => {
    expect(noGesamtnoteBasis({ ...bed, composition: undefined } as ProgrammeCatalog)).toBeNull();
  });
});
