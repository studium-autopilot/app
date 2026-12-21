/** The code forms of the Lehramt Mathematik catalogs, spread into `CODE_SHAPES` (`moduleCodeShapes.ts`, where each field is explained). */
import type { CodeShape } from "../moduleCodeShapes";

export const LA_MATHEMATIK_SHAPES: readonly CodeShape[] = [
  {
    // Fachbereich Mathematik, the Lehramt: "MAT-", the area's two digits and the module's two (MAT-10-10, MAT-80-02), listed one
    // by one so the three below stay out.
    department: "mathematik",
    pattern: "MAT-(?:10-1[01]|20-0[2356]|20-1[1-3]|20-20|30-40|40-54|50-01|80-0[1-3])",
    inText: true,
    examples: ["MAT-10-10", "MAT-20-05", "MAT-30-40", "MAT-40-54", "MAT-80-03"],
  },
  {
    // Three printed codes the M.Ed. PO 2026 gave other modules than PO 2018 (MAT-40-53 is PO 2018's Masterarbeit and PO 2026's
    // seminar): PO 2026 keeps the printed code, PO 2018 writes it with its prefix. Not in text: a title printing one names
    // whichever module the student's own catalog has.
    department: "mathematik",
    pattern: "MAT-40-5[1-3]",
    inText: false,
    examples: ["MAT-40-51", "MAT-40-52", "MAT-40-53"],
  },
  {
    // The M.Ed. PO 2018's prefixed forms of those three: each names one module in every catalog.
    department: "mathematik",
    pattern: "MEDMAT-MAT-40-5[1-3]",
    inText: true,
    examples: ["MEDMAT-MAT-40-51", "MEDMAT-MAT-40-53"],
  },
];
