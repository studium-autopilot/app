/** The code forms of the Lehramt Latein catalogs, spread into `CODE_SHAPES` (`moduleCodeShapes.ts`, where each field is explained). */
import type { CodeShape } from "../moduleCodeShapes";

export const LA_LATEIN_SHAPES: readonly CodeShape[] = [
  {
    // Philologisches Seminar: LAT-BE-2 to LAT-BE-10, the Fachdidaktik, the Einführungsmodul Latin shares with Greek, and the M.Ed.'s
    // LAT-ME-1 to LAT-ME-3.
    department: "klassische-philologie",
    pattern: "(?:LAT-GRI-BE-1|LAT-BE-(?:FD-1|10|[2-9])|LAT-ME-(?:FD|[1-3]))",
    inText: true,
    examples: ["LAT-GRI-BE-1", "LAT-BE-FD-1", "LAT-BE-2", "LAT-BE-10", "LAT-ME-FD", "LAT-ME-3"],
  },
];
