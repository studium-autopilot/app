/** The code forms of the Lehramt Sport catalogs, spread into `CODE_SHAPES` (`moduleCodeShapes.ts`, where each field is explained). */
import type { CodeShape } from "../moduleCodeShapes";

export const LA_SPORT_SHAPES: readonly CodeShape[] = [
  {
    // Institut für Sportwissenschaft, M.Ed.: SPW-ME-1 to SPW-ME-6 as the BT M.Ed. § 3, the BT B.Ed. 2026 § 3 Abs. 3 and the M.Ed.
    // handbook print them.
    department: "sportwissenschaft",
    pattern: "SPW-ME-[1-6]",
    inText: true,
    examples: ["SPW-ME-1", "SPW-ME-6"],
  },
  {
    // Institut für Sportwissenschaft, B.Ed.: the handbooks number the modules 0 to 12 without a code, so the catalogs write
    // SPW-BE-<number> after the M.Ed.'s printed SPW-ME- (SPW-BE15-1 and -2 for the two modules only the PO 2015 has). No title
    // prints these.
    department: "sportwissenschaft",
    pattern: "SPW-(?:BE-(?:1[0-2]|[0-9])|BE15-[12])",
    inText: false,
    examples: ["SPW-BE-0", "SPW-BE-12", "SPW-BE15-2"],
  },
];
