/**
 * The student's degree from the profile: a profile without parts, or whose parts don't start with its programme, is a single
 * programme exactly as before; stored parts that don't fit leave their slot missing; and every degree the bundled parts allow
 * composes into a consistent catalog with its rules. Bundled parts grow with every family, so these tests name the parts they
 * rely on and check what a rule excludes, never a whole list.
 */
import { describe, expect, it } from "vitest";
import { studyRulesOf } from "../regulations/registry";
import { catalogIssues } from "../rules/check";
import { trackRules } from "../rules/track";
import {
  catalogOf,
  choosesThesisPart,
  degreeOf,
  headedDegree,
  partOptions,
  partsForStart,
  partSlot,
  partsOfPick,
  partsWith,
  withPart,
} from "./degree";
import { FRAMES } from "./frames/index";
import { KRPO_2021 } from "./frames/krpo2021";
import { BED_2015, MED_2018 } from "./frames/lehramt";
import { programmeFamilies } from "./poChoice";
import { bundledCatalog, PROGRAMMES, type Programme } from "./registry";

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

  it("caps a Lehramt degree's additional CP for the degree as a whole, never as the sum of its parts' caps", () => {
    // B.Ed. BT IV § 1 Abs. 2 S. 1: 24 CP in both subjects and the Bildungswissenschaften together; M.Ed. AT § 1 Abs. 4 S. 4: 21.
    for (const [programme, cap] of [
      [BED, 24],
      [MED, 21],
    ] as const) {
      const catalog = catalogOf({ programme, parts: [programme] });
      expect(
        catalog.tracks.map((t) => trackRules(catalog, t.id).additionalMaxEcts),
        programme,
      ).toEqual(catalog.tracks.map(() => cap));
    }
  });

  it("has one catalog per frame for a slot it fills by itself, which degreeOf can take without asking", () => {
    // The Bildungswissenschaften are never picked: a second catalog in one frame (a new PO) would leave the slot missing for
    // every new degree until degreeOf picks between them, by the study start as a single programme's PO is.
    for (const frame of FRAMES) {
      for (const slot of frame.slots.roles.filter((s) => s.role === "education"))
        expect(partOptions(frame, slot, []).length, frame.id).toBeLessThanOrEqual(1);
    }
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
    for (const p of partOptions(BED_2015, partSlot(BED_2015) ?? minor, [BED]))
      expect(p.part?.subject).not.toBe("wirtschaftswissenschaft");
  });
});

describe("the picker's step per part", () => {
  it("is one step after the first part: the Nebenfach, the second subject; the Bildungswissenschaften are given", () => {
    expect(partSlot(KRPO_2021)?.role).toBe("minor");
    expect(partSlot(BED_2015)?.role).toBe("subject");
    expect(partSlot(MED_2018)?.role).toBe("subject");
    for (const frame of FRAMES) {
      const chosen = frame.slots.roles
        .filter((slot) => slot.role !== "education")
        .reduce((n, slot) => n + slot.count, 0);
      expect(chosen, frame.id).toBeLessThanOrEqual(2);
    }
  });

  it("starts a degree from a programme that heads one, and none from a single programme or a Nebenfach alone", () => {
    expect(headedDegree({ programme: BED })?.parts[0]).toBe(BED);
    expect(headedDegree({ programme: "ecoba-po2023" })).toBeNull();
    expect(headedDegree({ programme: "nf-bwl-po2023" })).toBeNull();
  });

  it("writes a pick of the second part, and 'Mein Fach fehlt' as the first part alone", () => {
    const degree = headedDegree({ programme: BED });
    if (!degree) throw new Error("B.Ed. heads a degree");
    expect(withPart(degree, null)).toEqual(degreeOf({ programme: BED, parts: [BED] })?.parts);
    const slot = partSlot(BED_2015);
    const other = slot ? partOptions(BED_2015, slot, [BED])[0] : undefined;
    if (other) {
      const parts = withPart(degree, other.id);
      expect(parts.slice(0, 2)).toEqual([BED, other.id]);
      expect(withPart({ ...degree, parts }, null)).not.toContain(other.id);
    }
  });

  it("clears the parts for a single programme picked, and keeps the other parts that fit a new first part", () => {
    const stored = { programme: BED, parts: [BED] };
    expect(partsOfPick(stored, "ecoba-po2023")).toBeUndefined();
    expect(partsOfPick(stored, "nf-bwl-po2023")).toBeUndefined();
    expect(partsOfPick({ programme: "ecoba-po2023" }, BED)?.[0]).toBe(BED);
    // A B.Ed. subject's partners don't fit an M.Ed. head.
    expect(
      partsOfPick({ programme: BED, parts: [BED, "bed-x-po2015"] }, MED)?.every(
        (id) => id === MED || roleOf(id) === "education",
      ),
    ).toBe(true);
  });

  it("keeps a B.Ed. from before parts a single programme when it is picked again, and a degree's parts when the degree is", () => {
    // CodeRabbit, #71: the Studiengang sheet stores the pick before its part step; a dismissed sheet must leave the profile as it was.
    expect(partsOfPick({ programme: BED }, BED)).toBeUndefined();
    // Parts an older app's other programme left beside it don't count, so they don't make it a degree either.
    expect(partsOfPick({ programme: BED, parts: ["ecoba-po2023"] }, BED)).toBeUndefined();
    const degree = degreeOf({ programme: BED, parts: [BED] })?.parts;
    expect(partsOfPick({ programme: BED, parts: [BED] }, BED)).toEqual(degree);
  });

  it("moves each part's PO with the study start, an id the app lacks kept, including education parts", () => {
    expect(partsForStart([BED, "bed-unbekannt-po2030"], "WS 2024/25", "WS 2025/26", "2026-01-10")).toEqual([
      BED,
      "bed-unbekannt-po2030",
    ]);
    // `programmeFamilies(PROGRAMMES)` includes education parts (unlike `PICKABLE_PROGRAMMES`), so a new Bildungswissenschaften PO migrates.
    const eduBase = PROGRAMMES.find((p) => p.id === "bed-bildungswissenschaften-po2015") as Programme;
    const eduNew: Programme = {
      ...eduBase,
      id: "bed-bildungswissenschaften-po2026",
      po: { name: "PO 2026", from: "WS 2026/27", until: null, sources: [] },
    };
    const eduOld: Programme = {
      ...eduBase,
      po: { name: "PO 2015", from: "WS 2015/16", until: "2030-09-30", sources: [] },
    };
    const families = programmeFamilies([...PROGRAMMES.filter((p) => p.id !== eduBase.id), eduOld, eduNew]);
    expect(partsForStart([BED, eduOld.id], "WS 2024/25", "WS 2026/27", "2026-10-15", families)).toEqual([
      BED,
      eduNew.id,
    ]);
    expect(programmeFamilies(PROGRAMMES).some((f) => f.pos.some((p) => p.part?.role === "education"))).toBe(true);
  });

  it("asks where the thesis goes only where more than one part may carry it", () => {
    expect(choosesThesisPart(BED_2015)).toBe(true);
    expect(choosesThesisPart(MED_2018)).toBe(true);
    expect(choosesThesisPart(KRPO_2021)).toBe(false);
  });
});

describe("partsWith", () => {
  const stored = { programme: BED, parts: [BED, "bed-englisch-po2015"] };

  it("keeps the parts while the programme stays, and drops them for another programme", () => {
    expect(partsWith(stored, BED)).toEqual(stored.parts);
    expect(partsWith(stored, "ecoba-po2023")).toBeUndefined();
    expect(partsWith({ programme: BED }, BED)).toBeUndefined();
  });

  it("drops known incompatible partners but preserves unknown future-bundle partners on same-family PO edits", () => {
    // Compatible partner stays across a PO/frame switch (pol2019 -> krpo2021).
    const pol = {
      programme: "hf-politikwissenschaft-po2019",
      parts: ["hf-politikwissenschaft-po2019", "nf-bwl-po2023"],
    };
    expect(partsWith(pol, "hf-politikwissenschaft-po2024")).toEqual(["hf-politikwissenschaft-po2024", "nf-bwl-po2023"]);
    // A known incompatible partner is dropped instead of being stored alongside the new PO.
    const withInvalid = {
      programme: "hf-politikwissenschaft-po2019",
      parts: ["hf-politikwissenschaft-po2019", "bed-wiwi-po2015"],
    };
    expect(partsWith(withInvalid, "hf-politikwissenschaft-po2024")).toEqual(["hf-politikwissenschaft-po2024"]);
    // An unknown partner synced from a newer bundle stays while the new PO still has an unfilled partner slot.
    const withFuturePartner = {
      programme: "hf-politikwissenschaft-po2019",
      parts: ["hf-politikwissenschaft-po2019", "nf-future-po2027"],
    };
    expect(partsWith(withFuturePartner, "hf-politikwissenschaft-po2024")).toEqual([
      "hf-politikwissenschaft-po2024",
      "nf-future-po2027",
    ]);
    // Once all slots of the new PO are filled by known parts, stray unknown ids are not kept.
    const alreadyFull = {
      programme: "hf-politikwissenschaft-po2019",
      parts: ["hf-politikwissenschaft-po2019", "nf-bwl-po2023", "nf-future-po2027"],
    };
    expect(partsWith(alreadyFull, "hf-politikwissenschaft-po2024")).toEqual([
      "hf-politikwissenschaft-po2024",
      "nf-bwl-po2023",
    ]);
    // A Lehramt PO switch keeps valid subjects, drops known incompatible ones, and fills the given education slot.
    const bed = {
      programme: "bed-englisch-po2015",
      parts: ["bed-englisch-po2015", BED, "med-bildungswissenschaften-po2018"],
    };
    expect(partsWith(bed, "bed-englisch-po2022")).toEqual([
      "bed-englisch-po2022",
      BED,
      "bed-bildungswissenschaften-po2015",
    ]);
    // A Lehramt PO switch with an unknown future second subject preserves it while the second subject slot is open.
    const bedFuture = {
      programme: "bed-englisch-po2015",
      parts: ["bed-englisch-po2015", "bed-future-po2027", "bed-bildungswissenschaften-po2015"],
    };
    expect(partsWith(bedFuture, "bed-englisch-po2022")).toEqual([
      "bed-englisch-po2022",
      "bed-bildungswissenschaften-po2015",
      "bed-future-po2027",
    ]);
  });
});

describe("every degree of bundled parts", () => {
  for (const frame of FRAMES) {
    const slot = partSlot(frame);
    for (const head of PROGRAMMES.filter(
      (p) => p.part?.frame === frame.id && p.part.role === frame.slots.roles[0]?.role,
    )) {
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
          for (const track of catalog.tracks)
            expect(catalog.rules[track.id]?.maxStudySemesters ?? null).toBe(rules?.allExamsBy?.studySemester ?? null);
          // Studium › Regeln says the cap the ECTS bar counts with.
          for (const track of catalog.tracks)
            expect(rules?.additional?.maxEcts ?? null, track.id).toBe(
              catalog.rules[track.id]?.additionalMaxEcts ?? null,
            );
        });
      }
    }
  }
});
