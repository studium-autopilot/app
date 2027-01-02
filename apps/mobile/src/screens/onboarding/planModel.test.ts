import {
  catalogOf,
  headedDegree,
  partOptions,
  partSlot,
  PROGRAMMES,
  withPart,
  type StudyProfile,
} from "@studium-autopilot/core";
import { describe, expect, it } from "vitest";
import { choosesThesisLater, planOf as planOrNone } from "./planModel";

const study = (programme: string, parts?: StudyProfile["parts"]) => {
  const profile = { programme, ...(parts ? { parts } : {}) } as StudyProfile;
  return { profile, catalog: catalogOf(profile) };
};
const planOf = (...of: Parameters<typeof planOrNone>) => planOrNone(...of) ?? [];
const ecoba = study("ecoba-po2023");

describe("the plan of a programme", () => {
  it("leaves open what depends on the Variante until it is chosen", () => {
    const open = (track: string) =>
      planOf(ecoba, track).flatMap(({ n, blocks }) => (blocks.some((block) => block.open) ? [n] : []));
    expect(open("open")).toEqual([3, 4, 5]);
    expect(open("economics")).toEqual([]);
  });

  it("has something to draw for every programme of the app", () => {
    const bare = PROGRAMMES.filter(({ id }) => !planOf(study(id), "open").some((s) => s.blocks.length));
    expect(bare.map(({ id }) => id)).toEqual([]);
  });

  it("has no plan to draw, instead of an empty one, for a Variante the catalog has none for", () => {
    expect(planOrNone(study("msc-international-business-po2023"), "doubleDegreeWithLanguage")).toBeNull();
  });

  it("never says a Lehramt degree waits for a Variante: its thesis is one block, whichever subject it is written in", () => {
    const wrong = PROGRAMMES.filter(({ id }) => choosesThesisLater(study(id).profile)).flatMap(({ id }) => {
      const degree = headedDegree(study(id).profile);
      const slot = degree && partSlot(degree.frame);
      if (!degree || !slot) return [id];
      return partOptions(degree.frame, slot, [id]).flatMap((second) => {
        const blocks = planOf(study(id, withPart(degree, second.id)), "open").flatMap((semester) => semester.blocks);
        const theses = blocks.filter((block) => block.name === "Abschlussarbeit").length;
        const ects = blocks.reduce((sum, block) => sum + block.ects, 0);
        const whole =
          theses === 1 && ects === (id.startsWith("bed") ? 180 : 120) && !blocks.some((block) => block.open);
        return whole ? [] : [`${id} + ${second.id}: ${theses} theses, ${ects} ECTS`];
      });
    });
    expect(wrong).toEqual([]);
  });
});
