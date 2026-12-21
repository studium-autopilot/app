/** The code forms of the Nebenfach Erziehungswissenschaft catalog of PO 2018, spread into `CODE_SHAPES` (`moduleCodeShapes.ts`, where each field is explained). */
import type { CodeShape } from "../moduleCodeShapes";

export const ERZIEHUNGSWISSENSCHAFT_NF_2018_SHAPES: readonly CodeShape[] = [
  {
    // The Nebenfach's version of 2012/2018, kept until 31.03.2030: AEWNF- before the handbook's bare number, since EWNF-1 to
    // EWNF-8b are other modules of the PO 2026; the modules it shares with the B.A. Erziehungswissenschaft keep their EWSA- codes.
    department: "erziehungswissenschaft",
    pattern: "AEWNF-(?:[12356]|8[ab])",
    inText: false,
    examples: ["AEWNF-1", "AEWNF-5", "AEWNF-8a", "AEWNF-8b"],
  },
];
