/** The code forms of the Philosophie and Philosophie/Ethik catalogs, spread into `CODE_SHAPES` (`moduleCodeShapes.ts`, where each field is explained). */
import type { CodeShape } from "../moduleCodeShapes";

export const PHILOSOPHIE_SHAPES: readonly CodeShape[] = [
  {
    // Philosophie at the Philosophisches Seminar: the B.Ed.'s PHIL-BE 01, the B.A.'s PHIL-BA 01 and the Hauptfach's PHIL-BA_HF 11,
    // the M.Ed.'s PHIL-ME_01, PHIL-ME_02a, as the handbooks print them (with a space where they print one).
    department: "philosophie",
    pattern: "PHIL-(?:BE 0[1-9]|BA (?:0[1-9]|10)|BA_HF 1[12]|ME_0(?:1|2[ab]?|3))",
    inText: true,
    examples: [
      "PHIL-BE 01",
      "PHIL-BE 09",
      "PHIL-BA 10",
      "PHIL-BA_HF 11",
      "PHIL-BA_HF 12",
      "PHIL-ME_01",
      "PHIL-ME_02b",
      "PHIL-ME_03",
    ],
  },
  {
    // The M.Ed. Masterarbeit PHIL-ME_04: 15 CP in the PO 2018, 18 CP with an oral exam in the PO 2026, whose catalog writes it
    // MEDPHIL-PHIL-ME_04. Not in text: a title printing PHIL-ME_04 names whichever the student's own catalog has.
    department: "philosophie",
    pattern: "PHIL-ME_04",
    inText: false,
    examples: ["PHIL-ME_04"],
  },
  {
    department: "philosophie",
    pattern: "MEDPHIL-PHIL-ME_04",
    inText: true,
    examples: ["MEDPHIL-PHIL-ME_04"],
  },
  {
    // M.A. Philosophie: five areas of four modules each (PHIL-MA_01-A to PHIL-MA_05-D) and the thesis PHIL-MA_06.
    department: "philosophie",
    pattern: "PHIL-MA_(?:0[1-5]-[A-D]|06)",
    inText: true,
    examples: ["PHIL-MA_01-A", "PHIL-MA_05-D", "PHIL-MA_06"],
  },
];
