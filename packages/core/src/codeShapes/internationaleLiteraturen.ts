/** The code forms of the Internationale Literaturen catalogs, spread into `CODE_SHAPES` (`moduleCodeShapes.ts`, where each field is explained). */
import type { CodeShape } from "../moduleCodeShapes";

export const INTERNATIONALE_LITERATUREN_SHAPES: readonly CodeShape[] = [
  {
    // B.A. Internationale Literaturen: IL_BA_01 to IL_BA_10, the Wahlpflichtmodul printed only in its two forms IL_BA_04_a and
    // IL_BA_04_b.
    department: "germanistik",
    pattern: "IL_BA_(?:0[1-35-9]|10|04_[ab])",
    inText: true,
    examples: ["IL_BA_01", "IL_BA_10", "IL_BA_04_a", "IL_BA_04_b"],
  },
  {
    // M.A. Internationale Literaturen: IL_MA_01 to IL_MA_09.
    department: "germanistik",
    pattern: "IL_MA_0[1-9]",
    inText: true,
    examples: ["IL_MA_01", "IL_MA_09"],
  },
];
