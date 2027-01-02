/** The code forms of the M.Sc. Chemie catalogs, spread into `CODE_SHAPES` (`moduleCodeShapes.ts`, where each field is explained). */
import type { CodeShape } from "../moduleCodeShapes";

export const CHEMIE_MASTER_SHAPES: readonly CodeShape[] = [
  {
    // Nine subjects, each with a main module, a minor module and a practical (ACH, ACN, ACMP), and the Zusatzqualifikationen with
    // the catalogs' prefix. Short enough to be a word of a title, so only among the student's own catalog's codes.
    department: "chemie",
    pattern: "(?:AC|OC|PC|AN|BC|MW|MC|SC|TC)(?:H|N|MP)|CHE-ZQM",
    inText: false,
    examples: ["ACH", "OCN", "PCMP", "ANN", "BCH", "MWMP", "TCH", "CHE-ZQM"],
  },
];
