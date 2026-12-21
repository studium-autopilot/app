/** The code forms of the Geschichte catalogs (Lehramt, B.A. Haupt- and Nebenfach), spread into `CODE_SHAPES` (`moduleCodeShapes.ts`, where each field is explained). */
import type { CodeShape } from "../moduleCodeShapes";

export const GESCHICHTE_SHAPES: readonly CodeShape[] = [
  {
    // Geschichte at the Seminar für Geschichte: the B.Ed.'s Gesch_BE_GM_1 and Gesch_BE_AM_H1, the M.Ed.'s Gesch_ME_AM_1 and
    // Gesch_ME_AB, the B.A.'s Gesch_BA_GM_1, Gesch_BA_WB and the Nebenfach's Gesch_BA_AM_1N.
    department: "geschichte",
    pattern: "Gesch_(?:BE_(?:GM_[1-5]|AM_H[1-3]|PM)|ME_(?:AM_[1-4]|AB)|BA_(?:GM_[1-4]|AM_[1-3]N?|WB|PM))",
    inText: true,
    examples: [
      "Gesch_BE_GM_1",
      "Gesch_BE_AM_H3",
      "Gesch_BE_PM",
      "Gesch_ME_AM_4",
      "Gesch_ME_AB",
      "Gesch_BA_WB",
      "Gesch_BA_AM_2N",
    ],
  },
];
