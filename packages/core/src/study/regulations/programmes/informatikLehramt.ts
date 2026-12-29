/**
 * The rules of the Lehramt subject Informatik over the whole study: B.Ed. under the Besonderer Teil of 2015 and M.Ed. under that of
 * 2018, both as amended in 2021, whose earlier versions ran out in 2024 and 2025. Read 29.12.2026 in the cumulated ordinances of
 * 05.08.2026; each value with its paragraph and page.
 */
import type { StudyRules } from "../types";
import { bedSubject, bt, inAdvance, medSubject } from "./lehramtPart";

const BED = bt("BT B.Ed. Informatik 2015", 2015);
const BED_2021 = bt("BT B.Ed. Informatik (Änderung 2021)", 2021);
const MED = bt("BT M.Ed. Informatik 2018", 2018);
const MED_2021 = bt("BT M.Ed. Informatik (Änderung 2021)", 2021);
const GRADE = "Fachnote: Schnitt aller benoteten Module des Fachs nach ECTS gewichtet, ohne die Abschlussarbeit";

export const INFORMATIK_LEHRAMT_RULES: readonly StudyRules[] = [
  bedSubject({
    catalogId: "bed-informatik-po2021",
    po: { name: "PO 2021", from: "WS 2021/22", until: null, sources: [BED_2021("Art. 2 S. 2", "S. 326")] },
    procedure: "bed2015-informatik",
    admission: {
      wording: "Bei einer Arbeit in Informatik verlangt das Fach keine bestimmten Module; die Arbeit ist auf Deutsch",
      sources: [BED("§ 6", "S. 541"), BED("§ 7", "S. 541")],
    },
    grade: { wording: GRADE, sources: [BED("§ 8", "S. 541")] },
    additional: inAdvance(24, "nur INFL03, INFL21 und INFL23 des M.Ed. vorab", BED_2021("BT § 3 Abs. 5", "S. 325")),
  }),
  medSubject({
    catalogId: "med-informatik-po2021",
    po: { name: "PO 2021", from: "WS 2021/22", until: null, sources: [MED_2021("Art. 2 S. 2", "S. 346")] },
    procedure: "med2018-informatik",
    admission: {
      wording:
        "Bei einer Arbeit in Informatik verlangt das Fach keine bestimmten Module, nur das bestandene Schulpraxissemester",
      sources: [MED("§ 6", "S. 887")],
    },
    grade: { wording: GRADE, sources: [MED("§ 8", "S. 887")] },
  }),
];
