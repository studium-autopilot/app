/** The code forms of the Slavistik and Lehramt Russisch catalogs, spread into `CODE_SHAPES` (`moduleCodeShapes.ts`, where each field is explained). */
import type { CodeShape } from "../moduleCodeShapes";

export const SLAVISTIK_SHAPES: readonly CodeShape[] = [
  {
    // B.A. Slavistik, both POs: the modules with one meaning.
    department: "slavistik",
    pattern: "SLA_BA_(?:07_[ab]|0[89]_[ab]|0[23567]|1[02])",
    inText: true,
    examples: ["SLA_BA_02", "SLA_BA_07", "SLA_BA_07_a", "SLA_BA_09_b", "SLA_BA_12"],
  },
  {
    // Three codes the PO of 2026 gave another module than that of 2012 (SLA_BA_11 was the Bachelorarbeit and is the
    // Überfachliche Bildung): a title's code names whichever the student's own catalog has.
    department: "slavistik",
    pattern: "SLA_BA_(?:0[14]|11)",
    inText: false,
    examples: ["SLA_BA_01", "SLA_BA_04", "SLA_BA_11"],
  },
  {
    // The PO 2026 catalogs' prefixed forms of those three name one module everywhere.
    department: "slavistik",
    pattern: "SLA26-SLA_BA_(?:0[14]|11)",
    inText: true,
    examples: ["SLA26-SLA_BA_01", "SLA26-SLA_BA_11"],
  },
  {
    // M.A. Slavistik: SLA_MA_A01 to C10 by Profilbereich, SLA_MA_03 to 09 shared by two, with SLA_MA_04.1.
    department: "slavistik",
    pattern: "SLA_MA_(?:[ABC](?:0[1-9]|10)|04\\.1|0[34689])",
    inText: true,
    examples: ["SLA_MA_A01", "SLA_MA_C10", "SLA_MA_03", "SLA_MA_04.1", "SLA_MA_09"],
  },
  {
    // Lehramt Russisch: the B.Ed.'s RU_Be_01 to 11, the M.Ed.'s RU-Me-1 to 7.
    department: "slavistik",
    pattern: "RU_Be_(?:0[1-9]|1[01])|RU-Me-[1-7]",
    inText: true,
    examples: ["RU_Be_01", "RU_Be_11", "RU-Me-1", "RU-Me-7"],
  },
];
