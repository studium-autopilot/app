/** The module codes of B.Sc. Medizintechnik (with the Universität Stuttgart) and B.Sc. Pflege (with the Hochschule Esslingen), one shape per PO. */
import type { CodeShape } from "../moduleCodeShapes";

export const MEDIZINTECHNIK_PFLEGE_SHAPES: readonly CodeShape[] = [
  {
    // PO 2024 and 2025 print MT24_ with the slot (MT24_1.2), the Kompetenzfeld (MT24_K12.4), the Ergänzungsbereich (MT24_E33), SQ or B.
    department: "medizintechnik",
    pattern: "MT24_(?:[1-4]\\.[1-6]|K\\d{1,2}(?:\\.[1-4])?|E\\d{1,2}|SQ[1-3]|B)",
    inText: true,
    examples: ["MT24_1.2", "MT24_K1", "MT24_K12.4", "MT24_E33", "MT24_SQ3", "MT24_B"],
  },
  {
    // PO 2020 prints the same slots bare (1.2.1, K6.1, E19.2), so its catalog writes MT20- before them.
    department: "medizintechnik",
    pattern: "MT20-(?:[1-4]\\.[1-6](?:\\.[12])?|K\\d{1,2}(?:\\.[1-4])?|E\\d{1,2}(?:\\.[12])?|SQ[12]|B)",
    inText: true,
    examples: ["MT20-1.2.1", "MT20-4.5", "MT20-K12.3", "MT20-E19.2", "MT20-SQ1", "MT20-B"],
  },
  {
    // Both POs of Pflege print bare numbers for different modules: PFL- is PO 2025, PFL20- PO 2020.
    department: "pflege",
    pattern: "PFL-(?:1\\.\\d{2}|[2-4]\\.\\d)|PFL20-(?:1\\.\\d{2}|2\\.0|2\\.[1-3]\\.[1-3]|[345]\\.\\d)",
    inText: true,
    examples: ["PFL-1.01", "PFL-3.8", "PFL-4.1", "PFL20-1.15", "PFL20-2.0", "PFL20-2.3.3", "PFL20-5.1"],
  },
];
