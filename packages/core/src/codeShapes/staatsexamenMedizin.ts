/** The module codes of the Staatsexamen programmes of the Medizinische Fakultät (`stex-humanmedizin-po2016`, `stex-zahnmedizin-po2022`). */
import type { CodeShape } from "../moduleCodeShapes";

export const STAATSEXAMEN_MEDIZIN_SHAPES: readonly CodeShape[] = [
  {
    // No document prints codes for these proofs. The numbers are the faculty's own in its course lists (e-Vorklinikheft, e-Klinikheft);
    // BP is a Blockpraktikum, EH Erste Hilfe, KPD Krankenpflegedienst, FAM Famulatur, PJ Praktisches Jahr, M1 to M3 the state exams.
    department: "medizin",
    pattern: "HM-(?:\\d{2}|BP[1-5]|EH|KPD|FAM|PJ|M[1-3])",
    inText: false,
    examples: ["HM-01", "HM-52", "HM-BP1", "HM-KPD", "HM-PJ", "HM-M1"],
  },
  {
    // The same with the numbers of the Leitfaden Zahnmedizin; PD is the Pflegedienst, SK the Sachkunde im Strahlenschutz.
    department: "zahnmedizin",
    pattern: "ZM-(?:\\d{2}|EH|PD|FAM|SK|Z[1-3])",
    inText: false,
    examples: ["ZM-01", "ZM-44", "ZM-PD", "ZM-SK", "ZM-Z3"],
  },
];
