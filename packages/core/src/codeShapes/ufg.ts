/** The code forms of the Ur- und Frühgeschichtliche Archäologie catalogs, spread into `CODE_SHAPES` (`moduleCodeShapes.ts`, where each field is explained). */
import type { CodeShape } from "../moduleCodeShapes";

export const UFG_SHAPES: readonly CodeShape[] = [
  {
    // Institut für Ur- und Frühgeschichte und Archäologie des Mittelalters, B.A.: "UFGAM_BA_" and the module's number, 1 to 11
    // (UFGAM_BA_1, UFGAM_BA_11).
    department: "ufg",
    pattern: "UFGAM_BA_(?:1[01]|[1-9])",
    inText: true,
    examples: ["UFGAM_BA_1", "UFGAM_BA_7", "UFGAM_BA_11"],
  },
];
