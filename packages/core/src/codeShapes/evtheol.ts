/** The code forms of the Lehramt Evangelische Theologie catalogs, spread into `CODE_SHAPES` (`moduleCodeShapes.ts`, where each field is explained). */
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
];
