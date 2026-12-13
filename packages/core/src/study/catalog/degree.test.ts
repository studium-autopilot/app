/**
 * The student's degree from the profile: a profile without parts, or whose parts don't start with its programme, is a single
 * programme exactly as before; stored parts that don't fit leave their slot missing; and every degree the bundled parts allow
 * composes into a consistent catalog with its rules. Bundled parts grow with every family, so these tests name the parts they
 * rely on and check what a rule excludes, never a whole list.
 */
import { describe, expect, it } from "vitest";
import { studyRulesOf } from "../regulations/registry";
import { catalogIssues } from "../rules/check";
import { catalogOf, degreeOf, partOptions, partsWith } from "./degree";
import { FRAMES } from "./frames/index";
import { KRPO_2021 } from "./frames/krpo2021";
import { BED_2015 } from "./frames/lehramt";
import { bundledCatalog, PROGRAMMES } from "./registry";

const BED = "bed-wiwi-po2015";
const MED = "med-wirtschaftswissenschaft-po2018";
const roleOf = (id: string) => PROGRAMMES.find((p) => p.id === id)?.part?.role;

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

  it("composes a Lehramt subject with the second subject missing, the Bildungswissenschaften given where the app has them", () => {
    const degree = degreeOf({ programme: BED, parts: [BED] });
    expect(degree?.parts[0]).toBe(BED);
    expect(degree?.missing).toContain("subject");
    // The given slot is filled by itself, or missing until its catalog is bundled: never both, never a subject in it.
    expect(degree?.parts.slice(1).map(roleOf)).toEqual(degree?.missing.includes("education") ? [] : ["education"]);
    const catalog = catalogOf({ programme: BED, parts: [BED] });
    expect(catalog.id.startsWith("bed2015:bed-wiwi-po2015")).toBe(true);
    // The only choice is where the thesis sits; its ids are the subject's own, as an older app reads them.
    expect(catalog.tracks.map((t) => [t.id, t.name])).toEqual([
      ["withThesis", "Bachelorarbeit in Wirtschaftswissenschaft"],
      ["withoutThesis", "Bachelorarbeit in einem anderen Fach"],
    ]);
  });

  it("leaves a slot missing for a part this version lacks, of another frame, or twice", () => {
    const degree = degreeOf({ programme: BED, parts: [BED, "bed-unbekannt-po2030", MED, BED] });
    expect(degree?.missing).toContain("subject");
    expect(degree?.parts).not.toContain(MED);
    expect(degree?.parts.filter((id) => id === BED)).toHaveLength(1);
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
    const all = partOptions(KRPO_2021, minor, []);
    expect(all.map((p) => p.id)).toEqual(expect.arrayContaining(["nf-bwl-po2023", "nf-vwl-po2023"]));
    expect(all.every((p) => p.part?.role === "minor")).toBe(true);
    const besides = partOptions(KRPO_2021, minor, ["nf-bwl-po2023"]).map((p) => p.id);
    expect(besides).toContain("nf-vwl-po2023");
    expect(besides).not.toContain("nf-bwl-po2023");
  });

  it("never offers a part of the same Fachgebiet as one chosen", () => {
    const subject = BED_2015.slots.roles[0];
    if (!subject) throw new Error("B.Ed. has a subject slot");
    for (const p of partOptions(BED_2015, subject, [BED])) expect(p.part?.subject).not.toBe("wirtschaftswissenschaft");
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
    // The slot after the first part: the first role again where it has room for two (Lehramt), else the next one chosen.
    const [first, ...rest] = frame.slots.roles;
    const slot = first && first.count > 1 ? first : rest.find((one) => one.role !== "education");
    for (const head of PROGRAMMES.filter((p) => p.part?.frame === frame.id && p.part.role === frame.slots.roles[0]?.role)) {
      // Each pick of the picker's step, and "Mein Fach fehlt"; the given slots fill themselves.
      const picks = [null, ...(slot ? partOptions(frame, slot, [head.id]).map((p) => p.id) : [])];
      for (const pick of picks) {
        const parts = [head.id, ...(pick ? [pick] : [])];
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
