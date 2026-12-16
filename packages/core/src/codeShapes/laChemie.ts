/** The code forms of the Lehramt Chemie catalogs, spread into `CODE_SHAPES` (`moduleCodeShapes.ts`, where each field is explained). */
import type { CodeShape } from "../moduleCodeShapes";

export const LA_CHEMIE_SHAPES: readonly CodeShape[] = [
  {
    // Chemie, the Lehramt: the subject's courses for Lehramtsstudierende (ACLA1, PCLA2) and the B.Ed.'s Fachdidaktik (FDCB1).
    department: "chemie",
    pattern: "(?:AC|OC|PC)LA[12]|FDCB[12]",
    inText: true,
    examples: ["ACLA1", "OCLA2", "PCLA1", "FDCB2"],
  },
  {
    // Chemie, the Lehramt's other modules: short letter codes a title may hold as a word (PLA, IMC), so only among the student's
    // own catalog's codes.
    department: "chemie",
    pattern: "PLA|ALAP|FDCB|BALA|FDCM|CLAM|IMC|VPC|MALA",
    inText: false,
    examples: ["PLA", "ALAP", "FDCB", "BALA", "FDCM", "CLAM", "IMC", "VPC", "MALA"],
  },
];
