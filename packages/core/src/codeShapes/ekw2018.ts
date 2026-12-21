/** The code forms of the B.A. Empirische Kulturwissenschaft catalogs of PO 2018, spread into `CODE_SHAPES` (`moduleCodeShapes.ts`, where each field is explained). */
import type { CodeShape } from "../moduleCodeShapes";

export const EKW_2018_SHAPES: readonly CodeShape[] = [
  {
    // The B.A.'s PO 2018 as its handbooks print it: Hauptfach B 1 ... B 13 with the überfachliche Kompetenzen as B 15, Nebenfach
    // B NF 1 ... B NF 4. A bare number names a module only among the student's own codes.
    department: "ekw",
    pattern: "B (?:NF [1-4]|1[0-35]|[1-9])",
    inText: false,
    examples: ["B 1", "B 13", "B 15", "B NF 4"],
  },
  {
    // The same with EKW18- before them, since PO 2025's EKW-B n are other modules: one module everywhere.
    department: "ekw",
    pattern: "EKW18-B (?:NF [1-4]|1[0-35]|[1-9])",
    inText: true,
    examples: ["EKW18-B 1", "EKW18-B 13", "EKW18-B 15", "EKW18-B NF 4"],
  },
];
