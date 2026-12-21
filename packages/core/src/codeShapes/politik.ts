/** The code forms of the Politikwissenschaft catalogs (PO 2024, Lehramt), spread into `CODE_SHAPES` (`moduleCodeShapes.ts`, where each field is explained). */
import type { CodeShape } from "../moduleCodeShapes";

export const POLITIK_SHAPES: readonly CodeShape[] = [
  {
    // Institut für Politikwissenschaft, B.A. Hauptfach and Nebenfach and the Lehramt subject: the handbooks print bare numbers (M1 ...
    // M18), so the catalogs put POL- before them; HF- and BED- where the Hauptfach's or the B.Ed.'s module has the number of
    // another (POL-HF-M7, POL-BED-M17), MEDPOL- for the M.Ed.'s modules 1 ... 8.
    department: "politikwissenschaft",
    pattern: "POL-(?:(?:HF|BED)-)?M[0-9]{1,2}|MEDPOL-[1-8]",
    inText: false,
    examples: ["POL-M1", "POL-M16", "POL-HF-M7", "POL-BED-M17", "MEDPOL-8"],
  },
];
