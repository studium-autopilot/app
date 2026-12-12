/**
 * The programme of a student whose programme the app has no catalog for yet ("Mein Studiengang fehlt", Philip, 05.12.): no
 * modules, no areas, one track without ECTS, so nothing the regulations decide is shown or guessed, and no ILIAS course is
 * sorted into another programme's modules. The app keeps what works without regulations (documents, dates, cards, mail) and
 * hides the rest. Never offered in `PROGRAMMES`; an app version without it reads the id as EcoBA (`programmeOf`).
 */
import type { ProgrammeCatalog } from "../rules/types";

export const OTHER_PROGRAMME = "other";

/** The one track: a catalog needs one, and the rules want a block for the grade's weights. */
const TRACK = "all";

/** Raw, as a bundled JSON file would be, so `parseCatalog` checks it as it checks those. */
export const OTHER_CATALOG_SOURCE = {
  id: OTHER_PROGRAMME,
  // For an assistant's snapshot (`agentProfile`), never shown by the app, which names the student's own words.
  programme: "Other programme (not in the app yet)",
  university: "Universität Tübingen",
  department: null,
  faculty: null,
  sources: [],
  modules: [],
  areas: [],
  tracks: [{ id: TRACK, name: "Studium" }],
  undecidedTrack: TRACK,
  rules: {
    [TRACK]: {
      totalEcts: 0,
      regularStudySemesters: 6,
      maxStudySemesters: 6,
      additionalMaxEcts: 0,
      blocks: [{ id: "own", name: "Studium", ects: { min: 0, max: 0 }, pool: { kind: "own" } }],
      sums: [],
      grade: { groups: [{ blocks: ["own"], weight: 1 }] },
      modelPlan: [],
    },
  },
  grades: { steps: [1, 1.3, 1.7, 2, 2.3, 2.7, 3, 3.3, 3.7, 4], passedUpTo: 4, decimals: 1 },
  gaps: [],
  unchecked: [],
} satisfies ProgrammeCatalog;
