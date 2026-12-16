/** The code forms of the Lehramt Englisch and Bildungswissenschaften catalogs, spread into `CODE_SHAPES` (`moduleCodeShapes.ts`, where each field is explained). */
import type { CodeShape } from "../moduleCodeShapes";

export const ENGLISCH_BIWI_SHAPES: readonly CodeShape[] = [
  {
    // Bildungswissenschaften of the Lehramt: the B.Ed.'s BWS 1 and BWS 2 (too generic for a title) and the M.Ed.'s BWS-ME 1 to 7.
    department: "erziehungswissenschaft",
    pattern: "BWS [12]",
    inText: false,
    examples: ["BWS 1", "BWS 2"],
  },
  {
    department: "erziehungswissenschaft",
    pattern: "BWS-ME [1-7]",
    inText: true,
    examples: ["BWS-ME 1", "BWS-ME 7"],
  },
  {
    // Lehramt Englisch: B.Ed. ENG_BE_1 to 13, M.Ed. ENG_ME_1 to 5. The B.Ed. PO 2015 printed ENG_BE_7 and 9 to 12 for other
    // modules than the PO 2022, which its catalog prefixes BEDENG-; so no ENG_BE_ code is looked for in a title without the
    // student's catalog.
    department: "anglistik",
    pattern: "ENG_BE_(?:1[0-3]|[1-9])",
    inText: false,
    examples: ["ENG_BE_1", "ENG_BE_13"],
  },
  {
    // The PO 2015 catalog's prefixed codes name one module everywhere, so a title with BEDENG-ENG_BE_12 never counts as PO 2022's
    // ENG_BE_12.
    department: "anglistik",
    pattern: "BEDENG-ENG_BE_(?:7|9|1[0-2])",
    inText: true,
    examples: ["BEDENG-ENG_BE_7", "BEDENG-ENG_BE_12"],
  },
  {
    department: "anglistik",
    pattern: "ENG_ME_[1-5]",
    inText: true,
    examples: ["ENG_ME_1", "ENG_ME_5"],
  },
];
