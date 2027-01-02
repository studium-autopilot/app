/** The code forms of the Griechisch and B.A. Latein catalogs, spread into `CODE_SHAPES` (`moduleCodeShapes.ts`, where each field is explained). */
import type { CodeShape } from "../moduleCodeShapes";

export const KLASSISCHE_PHILOLOGIE_SHAPES: readonly CodeShape[] = [
  {
    // Philologisches Seminar, B.A. Griechisch and Latein (GRI-BA-04, LAT-BA-14), the modules both share (GRI-LAT-BA-01), the
    // Nebenfach Griechisch's GRI-BA-11a, and the B.Ed. Griechisch's GRI-BE-2 to -9 and Fachdidaktik. Its LAT-GRI-BE-1 stands
    // with Latein's (`laLatein.ts`).
    department: "klassische-philologie",
    pattern:
      "(?:GRI-LAT-BA-(?:0[1-3]|0[89]|10)|GRI-BA-(?:0[4-7]|11a?|12|15)|LAT-BA-(?:0[4-7]|1[1-5])|GRI-BE-(?:FD-1|[2-9]))",
    inText: true,
    examples: ["GRI-LAT-BA-01", "GRI-BA-04", "GRI-BA-11a", "LAT-BA-14", "GRI-BE-2", "GRI-BE-FD-1"],
  },
];
