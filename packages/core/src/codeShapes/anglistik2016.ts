/** The code forms of the B.A. Anglistik/Amerikanistik catalogs of PO 2016, spread into `CODE_SHAPES` (`moduleCodeShapes.ts`, where each field is explained). */
import type { CodeShape } from "../moduleCodeShapes";

export const ANGLISTIK_2016_SHAPES: readonly CodeShape[] = [
  {
    // B.A. Anglistik/Amerikanistik (PO 2016): the handbooks print EAS_BA_01 to 13, partly for other modules than the PO 2022 of
    // English and American Studies; those the catalogs prefix AAK-. So no EAS_BA_ code is looked for in a title without the
    // student's catalog.
    department: "anglistik",
    pattern: "EAS_BA_(?:0[1-9]|1[0-3])",
    inText: false,
    examples: ["EAS_BA_01", "EAS_BA_13"],
  },
  {
    // The PO 2016 catalogs' prefixed codes name one module everywhere: AAK-EAS_BA_04, 06, 07, 09 and 12.
    department: "anglistik",
    pattern: "AAK-EAS_BA_(?:0[4679]|12)",
    inText: true,
    examples: ["AAK-EAS_BA_04", "AAK-EAS_BA_07", "AAK-EAS_BA_12"],
  },
];
