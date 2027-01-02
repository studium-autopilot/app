/** The code forms of the Geschichte catalogs (Lehramt, B.A. Haupt- and Nebenfach, M.A.), spread into `CODE_SHAPES` (`moduleCodeShapes.ts`, where each field is explained). */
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
  {
    // M.A. Geschichtswissenschaft: the Epochen- and Schwerpunktmodule (MA-EGW1, MA-SW2), the Lehrforschungsprojekte (MA-LPGW1) and
    // the semester abroad, internship, archive and thesis (MA-ASGW, MA-BPGW, MA-AKGW, MA-ABGW).
    department: "geschichte",
    pattern: "MA-(?:(?:EGW|LPGW|SW)[12]|(?:AS|BP|AK|AB)GW)",
    inText: true,
    examples: ["MA-EGW1", "MA-LPGW2", "MA-SW1", "MA-ASGW", "MA-BPGW", "MA-AKGW", "MA-ABGW"],
  },
  {
    // The Masterprofillinie Museum und Sammlungen as this M.A. prints it. Not in text: Empirische Kulturwissenschaft's catalog writes
    // the same printed code EKW-MA-MuSa-01, so a title printing it names whichever the student's own catalog has.
    department: "geschichte",
    pattern: "MA-MuSa-0[1-3]",
    inText: false,
    examples: ["MA-MuSa-01", "MA-MuSa-03"],
  },
];
