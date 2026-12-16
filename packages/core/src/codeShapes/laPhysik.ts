/** The code forms of the Lehramt Physik catalogs, spread into `CODE_SHAPES` (`moduleCodeShapes.ts`, where each field is explained). */
import type { CodeShape } from "../moduleCodeShapes";

export const LA_PHYSIK_SHAPES: readonly CodeShape[] = [
  {
    // Physik, the Lehramt under B.Ed. PO 2015 and M.Ed. PO 2018: BLP01–BLP09 and MLP10–MLP13.
    department: "physik",
    pattern: "BLP0[1-9]|MLP1[0-3]",
    inText: true,
    examples: ["BLP01", "BLP09", "MLP10", "MLP13"],
  },
];
