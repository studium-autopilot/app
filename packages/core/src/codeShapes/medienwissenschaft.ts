/** The code forms of the B.A. Medienwissenschaft catalogs, spread into `CODE_SHAPES` (`moduleCodeShapes.ts`, where each field is explained). */
import type { CodeShape } from "../moduleCodeShapes";

export const MEDIENWISSENSCHAFT_SHAPES: readonly CodeShape[] = [
  {
    // Institut für Medienwissenschaft, B.A. Haupt- and Nebenfach: the handbooks print generic numbers (G1, F2, L1, S1 I, S1a II,
    // P2), which the catalogs prefix, MEW- for the PO 2026 and MEWB- for the PO 2019, whose same numbers name partly other modules.
    // The prefixed form appears in no title, and the printed one only counts among the student's own codes.
    department: "medienwissenschaft",
    pattern: "MEWB?-(?:G[1-3]|F[12]|L1|S1 I|S2 II?|S1[ab] II|P[12])",
    inText: false,
    examples: ["MEW-G1", "MEW-S1 I", "MEW-S1a II", "MEW-S2 II", "MEWB-L1", "MEWB-P2"],
  },
];
