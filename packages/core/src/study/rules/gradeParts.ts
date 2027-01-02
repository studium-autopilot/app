/**
 * The Gesamtnote of a degree made of parts, in two steps: each part's Fachnote from
 * its own groups by its own weighting, cut to its own decimals, then the parts by the frame's weights, scaled to the parts that
 * have grades, as groups are within a programme. The thesis is a part of its own where the frame weighs it so (Lehramt). A part
 * whose scale isn't the degree's (a Nebenfach in Punkten) forms and cuts its Fachnote on its own scale, and the degree has no
 * Gesamtnote: no ordinance says at which step a Fachnote in Punkten becomes a German grade.
 */
import { truncateDecimals } from "../plan/gradeInput";
import type { GradePart } from "./types";

export interface PartGrade {
  part: number | "thesis";
  /** The part's Fachnote on its own scale (`GradePart.scale`, else the degree's), cut to its decimals; null without graded modules. */
  mean: number | null;
  /** Its share of the Gesamtnote at the end. */
  weight: number;
  /** Graded ECTS so far. */
  ects: number;
  /** The part's ordinance leaves open how `mean` is formed; absent without one. */
  unconfirmed?: true;
}

interface GroupInput {
  /** The group's weight in its part: a share, or a factor on its graded ECTS. */
  weight: number;
  ects: number;
  mean: number | null;
  /** ECTS the group ends with, for factor weights (`groupTotals`). */
  total: number;
}

/** Shares of a part's groups at the end: their weights, or with factors their final ECTS times their factor. */
function groupShares(part: GradePart, groups: readonly GroupInput[]): number[] {
  const members = part.groups.map((index) => groups[index] as GroupInput);
  const weighed = part.weighting === "factor" ? members.map((g) => g.weight * g.total) : members.map((g) => g.weight);
  const all = weighed.reduce((total, w) => total + w, 0);
  if (all > 0) return weighed.map((w) => w / all);
  const factors = members.reduce((total, g) => total + g.weight, 0);
  return members.map((g) => (factors > 0 ? g.weight / factors : 0));
}

function partMean(part: GradePart, groups: readonly GroupInput[]): number | null {
  let weight = 0;
  let sum = 0;
  for (const index of part.groups) {
    const group = groups[index];
    if (!group || group.mean === null) continue;
    const w = part.weighting === "factor" ? group.weight * group.ects : group.weight;
    weight += w;
    sum += w * group.mean;
  }
  return weight > 0 ? truncateDecimals(sum / weight, part.decimals) : null;
}

/**
 * The parts' grades, the Gesamtnote before its cut, and each group's share of the Gesamtnote at the end (its part's share times
 * its share in the part; 0 for a group of an ungraded part). `raw` is null where a part grades on its own scale (`GradePart.scale`).
 */
export function partsGrade(
  parts: readonly GradePart[],
  groups: readonly GroupInput[],
): { raw: number | null; parts: PartGrade[]; groupWeights: number[] } {
  const all = parts.reduce((total, part) => total + part.weight, 0);
  const groupWeights = groups.map(() => 0);
  const grades = parts.map((part): PartGrade => {
    const share = all > 0 ? part.weight / all : 0;
    groupShares(part, groups).forEach((inPart, offset) => {
      const index = part.groups[offset] as number;
      groupWeights[index] = share * inPart;
    });
    const ects = part.groups.reduce((total, index) => total + (groups[index]?.ects ?? 0), 0);
    const mean = partMean(part, groups);
    const unconfirmed = part.unconfirmed && mean !== null ? { unconfirmed: true as const } : {};
    return { part: part.part, mean, weight: share, ects, ...unconfirmed };
  });
  if (parts.some((part) => part.scale)) return { raw: null, parts: grades, groupWeights };
  let weight = 0;
  let sum = 0;
  for (const grade of grades) {
    if (grade.mean === null) continue;
    weight += grade.weight;
    sum += grade.weight * grade.mean;
  }
  return { raw: weight > 0 ? sum / weight : null, parts: grades, groupWeights };
}
