/** The code forms of the B.A. Anglistik/Amerikanistik catalogs of PO 2016, spread into `CODE_SHAPES` (`moduleCodeShapes.ts`, where each field is explained). */
import type { CodeShape } from "../moduleCodeShapes";

export const ANGLISTIK_2016_SHAPES: readonly CodeShape[] = [
  {
    // The PO 2016 catalogs' prefixed codes name one module everywhere: AAK-EAS_BA_04, 06, 07, 09 and 12.
    department: "anglistik",
    pattern: "AAK-EAS_BA_(?:0[4679]|12)",
    inText: true,
    examples: ["AAK-EAS_BA_04", "AAK-EAS_BA_07", "AAK-EAS_BA_12"],
  },
];
