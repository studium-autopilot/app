/** The code forms of the Allgemeine Rhetorik catalogs, spread into `CODE_SHAPES` (`moduleCodeShapes.ts`, where each field is explained). */
import type { CodeShape } from "../moduleCodeShapes";

export const RHETORIK_SHAPES: readonly CodeShape[] = [
  {
    // B.A. Allgemeine Rhetorik: PO 2026's Hauptfach RHT_BA-01 to -08 and Nebenfach RHT_BA-11 to -16, PO 2023's RHT_BA-1 to -10
    // and RHT_BA-12 to -17. The two POs print the same codes for different modules (RHT_BA-01: 12 CP in 2026, 9 in 2023;
    // RHT_BA-12), so none is distinctive: a title's code counts only where the student's own catalog has it.
    department: "rhetorik",
    pattern: "RHT_BA-(?:0[1-8]|1[0-7]|[1-9])",
    inText: false,
    examples: ["RHT_BA-01", "RHT_BA-08", "RHT_BA-1", "RHT_BA-10", "RHT_BA-16"],
  },
  {
    // PO 2023's catalogs write their codes with ARHT-: ARHT-RHT_BA-1, ARHT-RHT_BA-17.
    department: "rhetorik",
    pattern: "ARHT-RHT_BA-(?:[1-9]|10|1[2-7])",
    inText: true,
    examples: ["ARHT-RHT_BA-1", "ARHT-RHT_BA-10", "ARHT-RHT_BA-12", "ARHT-RHT_BA-17"],
  },
  {
    // M.A. Allgemeine Rhetorik: PO 2026's RHT_MA-01 to -14, PO 2023's and 2019's RHT_MA-1 to -14, the same modules.
    department: "rhetorik",
    pattern: "RHT_MA-(?:0?[1-9]|1[0-4])",
    inText: true,
    examples: ["RHT_MA-01", "RHT_MA-1", "RHT_MA-14"],
  },
];
