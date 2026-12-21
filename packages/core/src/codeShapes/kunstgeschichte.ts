/** The code forms of the Kunstgeschichte catalogs, spread into `CODE_SHAPES` (`moduleCodeShapes.ts`, where each field is explained). */
import type { CodeShape } from "../moduleCodeShapes";

export const KUNSTGESCHICHTE_SHAPES: readonly CodeShape[] = [
  {
    // Kunsthistorisches Institut, B.A. Kunstgeschichte: "KUG-BA-" and two digits, 01 to 09 for the Hauptfach, 10 and 11 for the
    // Nebenfach (KUG-BA-04, KUG-BA-11).
    department: "kunstgeschichte",
    pattern: "KUG-BA-(?:0[1-9]|1[01])",
    inText: true,
    examples: ["KUG-BA-01", "KUG-BA-09", "KUG-BA-11"],
  },
];
