/**
 * Older Fachbereich general parts for three-year B.A. combinations before KRPO 2021: one Hauptfach of 99 CP (with the 12-CP
 * Bachelorarbeit) plus 21 CP überfachliche Kompetenzen, one Nebenfach of 60 CP of any frame, and the Gesamtnote weighted
 * 5 : 3 (Hauptfach : Nebenfach), cut to two decimals. A four-year combination has a larger Hauptfach and its own weights.
 */
import type { RuleSource } from "../../regulations/types";
import type { Frame } from "./types";

const DEFAULT_GRADE_WORDING =
  "Fachnote des Hauptfachs fünffach, des Nebenfachs dreifach gewichtet; zwei Dezimalstellen, alle weiteren gestrichen";

export interface OldBaFrameInput {
  id: string;
  name: string;
  slotSources: readonly RuleSource[];
  gradeSources: readonly RuleSource[];
  gradeWording?: string;
  weights?: { major: number; minor: number };
}

export function oldBaFrame(input: OldBaFrameInput): Frame {
  return {
    id: input.id,
    name: input.name,
    slots: {
      roles: [
        { role: "major", count: 1 },
        { role: "minor", count: 1, accepts: "any" },
      ],
      sources: input.slotSources,
    },
    thesis: { roles: ["major"], weight: null },
    grade: {
      weights: input.weights ?? { major: 5, minor: 3 },
      decimals: 2,
      cut: true,
      wording: input.gradeWording ?? DEFAULT_GRADE_WORDING,
      sources: input.gradeSources,
    },
  };
}
