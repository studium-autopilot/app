/** The code forms of the B.A. Empirische Kulturwissenschaft catalogs (PO 2025), spread into `CODE_SHAPES` (`moduleCodeShapes.ts`, where each field is explained). */
import type { CodeShape } from "../moduleCodeShapes";

export const EKW_SHAPES: readonly CodeShape[] = [
  {
    // Empirische Kulturwissenschaft, B.A. Hauptfach (B 1 ... B 11) and Nebenfach (BN 1 ... BN 6), with EKW- before them as the M.A.'s
    // (codePrefix EKW-). The prefixed code names one module everywhere, so it is looked for in any title: a PO 2018 student's own
    // "B 1" inside "EKW-B 1" then never counts.
    department: "ekw",
    pattern: "EKW-BN? (?:1[01]|[1-9])",
    inText: true,
    examples: ["EKW-B 1", "EKW-B 11", "EKW-BN 6"],
  },
];
