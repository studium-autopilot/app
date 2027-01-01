/**
 * The code forms of the B.Sc. and M.Sc. Mathematik and the M.Sc. Mathematical Physics, next to the Lehramt's (`laMathematik.ts`),
 * spread into `CODE_SHAPES` (`moduleCodeShapes.ts`, where each field is explained). Listed one by one, as the Lehramt's are, so
 * the codes two POs give different modules stay apart from the others.
 */
import type { CodeShape } from "../moduleCodeShapes";

export const MATHEMATIK_SHAPES: readonly CodeShape[] = [
  {
    // "MAT-", the area's two digits and the module's two, for every module with one meaning in all POs.
    department: "mathematik",
    pattern:
      "MAT-(?:" +
      "00-(?:1[0-9]|20)|10-(?:0[12]|12)|20-0[14]|30-(?:0[1-3]|10|20|30|5[0-6]|6[2-7])|" +
      "40-(?:0[1-3]|11|3[1-3]|4[1-3])|45-(?:0[1-3]|1[1-57-9]|2[0-24-9]|3[12]|4[01])|" +
      "50-(?:0[2-4]|1[0-246-9]|2[1-35-79]|30|40|50)|" +
      "55-(?:0[1-79]|1[0-5]|2[1268]|3[2-4]|4[126]|5[12]|6[1-5]|7[01])|" +
      "60-(?:0[124-79]|1[12]|3[056])|65-(?:05|1[1-5]|2[1-4]|3[236-9]|4[01])|" +
      "70-(?:0[1-46]|1[156]|2[0-25]|3[035]|40|51)|75-(?:0[1-9]|1[0-2]|2[023])|90-0[14]" +
      ")",
    inText: true,
    examples: ["MAT-10-01", "MAT-20-04", "MAT-30-20", "MAT-45-01", "MAT-65-12", "MAT-90-04"],
  },
  {
    // Printed codes PO 2026 gave other CP or another module than the PO before it. Not in text: a title printing one names
    // whichever module the student's own catalog has.
    department: "mathematik",
    pattern:
      "MAT-(?:" +
      "00-21|30-(?:5[7-9]|6[01])|45-(?:16|23|30)|50-(?:0[56]|1[35]|2[048])|" +
      "55-(?:08|2[457]|4[3-57-9]|53|60)|60-(?:0[38]|10)|65-31|70-(?:05|12|3[124])|75-21" +
      ")",
    inText: false,
    examples: ["MAT-00-21", "MAT-30-57", "MAT-50-05", "MAT-75-21"],
  },
  {
    // The older POs' prefixed forms of those: each names one module in every catalog.
    department: "mathematik",
    pattern:
      "OLDMAT-MAT-(?:" +
      "00-21|30-(?:5[7-9]|6[01])|45-(?:16|23|30)|50-(?:0[56]|1[35]|2[048])|" +
      "55-(?:08|2[457]|4[3-57-9]|53|60)|60-(?:0[38]|10)|65-31|70-(?:05|12|3[124])|75-21" +
      ")",
    inText: true,
    examples: ["OLDMAT-MAT-00-21", "OLDMAT-MAT-30-61", "OLDMAT-MAT-75-21"],
  },
];
