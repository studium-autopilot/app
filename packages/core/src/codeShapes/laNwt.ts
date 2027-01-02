/** The code forms of the Lehramt Naturwissenschaft und Technik catalogs, spread into `CODE_SHAPES` (`moduleCodeShapes.ts`, where each field is explained). */
import type { CodeShape } from "../moduleCodeShapes";

export const LA_NWT_SHAPES: readonly CodeShape[] = [
  {
    // Naturwissenschaft und Technik: BNWT01 to BNWT12 and the replacements BNWTE1 to BNWTE3 of the B.Ed. PO 2025, the M.Ed.'s
    // MNWT01 (PO 2025) and MNWT11 (PO 2018). Not in text: the B.Ed. PO 2015 prints BNWT01 to BNWT10 for other modules.
    department: "physik",
    pattern: "BNWT(?:0[1-9]|1[0-2]|E[1-3])|MNWT(?:0[1-3]|1[1-3])",
    inText: false,
    examples: ["BNWT01", "BNWT12", "BNWTE3", "MNWT02", "MNWT13"],
  },
  {
    // The B.Ed. PO 2015's own modules with the catalog's prefix (NWT15-BNWT05), the theses, printed as a bare BA and MA, and its
    // replacement for Physik, printed without a code.
    department: "physik",
    pattern: "NWT15-(?:BNWT(?:0[1-9]|10)|BA)|NWT-(?:[BM]A|ERSATZ)",
    inText: false,
    examples: ["NWT15-BNWT01", "NWT15-BNWT10", "NWT15-BA", "NWT-BA", "NWT-MA", "NWT-ERSATZ"],
  },
];
