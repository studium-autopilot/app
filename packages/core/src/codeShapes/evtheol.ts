/** The code forms of the Evangelische Theologie catalogs (Lehramt, Nebenfach), spread into `CODE_SHAPES` (`moduleCodeShapes.ts`, where each field is explained). */
import type { CodeShape } from "../moduleCodeShapes";

export const EVTHEOL_SHAPES: readonly CodeShape[] = [
  {
    // Evangelische Theologie's Lehramt modules, which the ordinances print bare (B1a, B6d, M3): the catalogs write them EVTH-B1a,
    // EVTH-M3.
    department: "evtheol",
    pattern: "EVTH-(?:B[1-4][ab]|B6[a-d]|B[578]|M[1-4])",
    inText: true,
    examples: ["EVTH-B1a", "EVTH-B4b", "EVTH-B5", "EVTH-B6d", "EVTH-B8", "EVTH-M1", "EVTH-M4"],
  },
  {
    // The Bachelor's Nebenfach, whose handbook prints 1, 2.AT to 3.PT, 4 and 5: two modules for each of six focuses.
    department: "evtheol",
    pattern: "EVTH-N(?:[23]-(?:AT|BA|NT|KG|ST|PT)|[145])",
    inText: true,
    examples: ["EVTH-N1", "EVTH-N2-AT", "EVTH-N3-PT", "EVTH-N5"],
  },
];
