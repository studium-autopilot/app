/** The code forms of the B.A. Politikwissenschaft catalogs of PO 2019, spread into `CODE_SHAPES` (`moduleCodeShapes.ts`, where each field is explained). */
import type { CodeShape } from "../moduleCodeShapes";

export const POLITIK_2019_SHAPES: readonly CodeShape[] = [
  {
    // The Institut's older parts (B.A. PO 2019, B.Ed. before 2024): modules no PO 2024 module matches carry APOL- and their old
    // number, NF- and BED- where the Nebenfach's or the B.Ed.'s module of that number is another (APOL-NF-M1, APOL-BED-M4).
    department: "politikwissenschaft",
    pattern: "APOL-(?:M(?:1|7|9|1[256])|NF-M1|BED-M(?:4|7|9|10))",
    inText: false,
    examples: ["APOL-M1", "APOL-M16", "APOL-NF-M1", "APOL-BED-M4", "APOL-BED-M10"],
  },
];
