/** The module codes of the Staatsexamen Pharmazie (`stex-pharmazie-po2008`). */
import type { CodeShape } from "../moduleCodeShapes";

export const STAATSEXAMEN_PHARMAZIE_SHAPES: readonly CodeShape[] = [
  {
    // The Prüfungsordnung numbers the Grundstudium's modules 1.1 to 4.3. The letters are the Approbationsordnung's Stoffgebiete E to K;
    // FAM is the Famulatur, PA and BU the practical training and its courses, P1 to P3 the three parts of the state exam.
    department: "pharmazie",
    pattern: "PHARM-(?:[1-4]\\.[1-4]|[E-K][1-4]|FAM|PA|BU|P[1-3])",
    inText: false,
    examples: ["PHARM-1.1", "PHARM-4.3", "PHARM-I4", "PHARM-FAM", "PHARM-P1"],
  },
];
