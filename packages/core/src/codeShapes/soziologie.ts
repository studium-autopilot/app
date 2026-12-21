/** The code forms of the B.A. Soziologie catalogs (PO 2023), spread into `CODE_SHAPES` (`moduleCodeShapes.ts`, where each field is explained). */
import type { CodeShape } from "../moduleCodeShapes";

export const SOZIOLOGIE_SHAPES: readonly CodeShape[] = [
  {
    // Institut für Soziologie, B.A. Hauptfach and Nebenfach: "So-B" and the module's number (So-B1, So-B3.2), the Nebenfach's own with
    // BN (So-BN4.1, So-BN6). PO 2018 and PO 2023 print So-B1 and So-B4.2 for different modules, so the printed form counts only
    // among the student's own codes.
    department: "soziologie",
    pattern: "So-BN?[0-9](?:\\.[0-9])?",
    inText: false,
    examples: ["So-B1", "So-B3.2", "So-B8", "So-BN4.1", "So-BN6"],
  },
];
