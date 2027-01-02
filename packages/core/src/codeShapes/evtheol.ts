/** The code forms of the Evangelische Theologie catalogs (Lehramt, Kirchlicher Abschluss, Diplom), spread into `CODE_SHAPES` (`moduleCodeShapes.ts`, where each field is explained). */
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
    // Kirchlicher Abschluss, printed with a space before the number: EvTh-AT 1a, EvTh-PT 2.1, EvTh-IntegrM 3, EvTh-Zwi-Prüf.
    department: "evtheol",
    pattern:
      "EvTh-(?:(?:AT|NT|KG|ST) [12][ab]|PT [12]\\.[12]|IntM [12]|IntegrM [1-3]|Wahl 3|Zwi-Prüf|Prop|Phil|RW|BA|Jud|Exam)",
    inText: true,
    examples: ["EvTh-AT 1a", "EvTh-PT 2.1", "EvTh-IntM 1", "EvTh-IntegrM 3", "EvTh-Zwi-Prüf", "EvTh-Exam"],
  },
  {
    // Diplom: the Akademische Abschlussprüfung's Grundstudium (G), Hauptstudium (H) and Examensphase (E).
    department: "evtheol",
    pattern: "AA\\.(?:G\\.(?:[1-4][ab]|[05678]|10)|H\\.(?:[1-4][ab]|[5-8])|E\\.[1-4])",
    inText: true,
    examples: ["AA.G.0", "AA.G.1a", "AA.G.10", "AA.H.4b", "AA.H.8", "AA.E.4"],
  },
];
