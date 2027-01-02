/** The code forms of the Lehramt Informatik catalogs, spread into `CODE_SHAPES` (`moduleCodeShapes.ts`, where each field is explained). */
import type { CodeShape } from "../moduleCodeShapes";

export const LA_INFORMATIK_SHAPES: readonly CodeShape[] = [
  {
    // Informatik's own Lehramt modules (INFL01 Fachdidaktik I, INFL20 Wahlpflichtmodul I); the others are the B.Sc.'s INFM ones.
    department: "informatik",
    pattern: "INFL[0-9]{2}",
    inText: true,
    examples: ["INFL01", "INFL10", "INFL31"],
  },
];
