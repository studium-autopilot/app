/** The code forms of the B.A. Politikwissenschaft catalogs of PO 2018, spread into `CODE_SHAPES` (`moduleCodeShapes.ts`, where each field is explained). */
import type { CodeShape } from "../moduleCodeShapes";

export const POLITIK_2018_SHAPES: readonly CodeShape[] = [
  {
    // The B.A. PO 2018's Vertiefungen 9 to 13, which the later POs don't have: POL18- before the 2018 handbook's number.
    department: "politikwissenschaft",
    pattern: "POL18-M(?:9|1[0-3])",
    inText: false,
    examples: ["POL18-M9", "POL18-M13"],
  },
];
