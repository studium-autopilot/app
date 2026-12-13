/**
 * The student's degree from the profile: a profile without parts, or whose parts don't start with its programme, is a single
 * programme exactly as before; stored parts that don't fit leave their slot missing; and every degree the bundled parts allow
 * composes into a consistent catalog with its rules.
 */
import { describe, expect, it } from "vitest";
import { studyRulesOf } from "../regulations/registry";
import { catalogIssues } from "../rules/check";
import { catalogOf, degreeOf, partOptions, partsWith } from "./degree";
import { FRAMES } from "./frames/index";
import { KRPO_2021 } from "./frames/krpo2021";
import { bundledCatalog, PROGRAMMES } from "./registry";

const BED = "bed-wiwi-po2015";

describe("degreeOf", () => {
  it("leaves a profile without parts a single programme, as it was before parts existed", () => {
    expect(degreeOf({ programme: BED })).toBeNull();
    expect(catalogOf({ programme: BED })).toBe(bundledCatalog(BED));
    expect(catalogOf({})).toBe(bundledCatalog());
  });

  it("reads parts only while they start with the programme: an older app that chose another programme left them behind", () => {
    expect(degreeOf({ programme: "ecoba-po2023", parts: [BED] })).toBeNull();
    expect(catalogOf({ programme: "ecoba-po2023", parts: [BED] }).id).toBe("ecoba-po2023");
  });

  it("composes a Lehramt subject with the slots the app has no catalog for yet", () => {
    const degree = degreeOf({ programme: BED, parts: [BED] });
    expect(degree?.parts).toEqual([BED]);
    expect(degree?.missing).toEqual(["subject", "education"]);
    const catalog = catalogOf({ programme: BED, parts: [BED] });
    expect(catalog.id).toBe("bed2015:bed-wiwi-po2015");
    // The only choice is where the thesis sits; its ids are the subject's own, as an older app reads them.
    expect(catalog.tracks.map((t) => [t.id, t.name])).toEqual([
      ["withThesis", "Bachelorarbeit in Wirtschaftswissenschaft"],
      ["withoutThesis", "Bachelorarbeit in einem anderen Fach"],
    ]);
  });

  it("leaves a slot missing for a part this version lacks, of another frame, or twice", () => {
    expect(degreeOf({ programme: BED, parts: [BED, "bed-unbekannt-po2030", "med-wirtschaftswissenschaft-po2018", BED] })?.missing).toEqual(["subject", "education"]);
  });

  it("is no degree where the programme isn't its frame's first part", () => {
    expect(degreeOf({ programme: "nf-bwl-po2023", parts: ["nf-bwl-po2023"] })).toBeNull();
    expect(catalogOf({ programme: "nf-bwl-po2023", parts: ["nf-bwl-po2023"] }).id).toBe("nf-bwl-po2023");
  });
});

describe("partOptions", () => {
  const minor = KRPO_2021.slots.roles[1];
  if (!minor) throw new Error("KRPO has a minor slot");

  it("offers the frame's catalogs of the slot's role that combine with the chosen parts", () => {
    expect(partOptions(KRPO_2021, minor, []).map((p) => p.id)).toEqual(["nf-bwl-po2023", "nf-vwl-po2023"]);
    expect(partOptions(KRPO_2021, minor, ["nf-bwl-po2023"]).map((p) => p.id)).toEqual(["nf-vwl-po2023"]);
  });
});

describe("partsWith", () => {
  const stored = { programme: BED, parts: [BED, "bed-englisch-po2015"] };

  it("keeps the parts while the programme stays, and drops them for another programme", () => {
    expect(partsWith(stored, BED)).toEqual(stored.parts);
    expect(partsWith(stored, "ecoba-po2023")).toBeUndefined();
    expect(partsWith({ programme: BED }, BED)).toBeUndefined();
  });
});

describe("every degree of bundled parts", () => {
  for (const frame of FRAMES) {
    for (const head of PROGRAMMES.filter((p) => p.part?.frame === frame.id && p.part.role === frame.slots.roles[0]?.role)) {
      const others = frame.slots.roles.slice(1).map((slot) => partOptions(frame, slot, [head.id]));
      const combos = others.reduce<string[][]>((all, options) => all.flatMap((combo) => [combo, ...options.map((o) => [...combo, o.id])]), [[]]);
      for (const rest of combos) {
        const parts = [head.id, ...rest];
        it(`${parts.join(" + ")} composes, with its rules`, () => {
          const catalog = catalogOf({ programme: head.id, parts });
          expect(catalogIssues(catalog)).toEqual([]);
          const rules = studyRulesOf(catalog.id);
          expect(rules?.po).toEqual(studyRulesOf(head.id)?.po);
          expect(rules?.grade.decimals).toBe(frame.grade.decimals);
          for (const track of catalog.tracks) expect(catalog.rules[track.id]?.maxStudySemesters ?? null).toBe(rules?.allExamsBy?.studySemester ?? null);
        });
      }
    }
  }
});
