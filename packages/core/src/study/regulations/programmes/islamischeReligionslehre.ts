/**
 * The rules of the Lehramt subject Islamische Religionslehre (Zentrum für Islamische Theologie) over the whole study: B.Ed. under
 * the Besonderer Teil of 2015 and M.Ed. under that of 2018, both as amended in 2020, whose earlier versions ran out in 2025 and
 * 2023. Read 29.12.2026 in the cumulated ordinances of 05.08.2026; each value with its paragraph and page.
 */
import type { StudyRules } from "../types";
import { bedSubject, bt, inAdvance, medSubject } from "./lehramtPart";

const BED = bt("BT B.Ed. Islamische Religionslehre 2015", 2015);
const BED_2020 = bt("BT B.Ed. Islamische Religionslehre (Änderungen 2020)", 2020);
const MED = bt("BT M.Ed. Islamische Religionslehre 2018", 2018);
const MED_2020 = bt("BT M.Ed. Islamische Religionslehre (Änderung 2020)", 2020);
const LANGUAGES = {
  wording:
    "wer Arabisch und die zweite Sprache (Türkisch, Persisch oder eine anerkannte andere) erst im Studium lernt, dafür zusammen bis zu 2 Semester später; darüber entscheidet der Allgemeine Prüfungsausschuss",
  ref: "§ 1 Abs. 8 S. 2-4",
};
const GRADE = "Fachnote: Schnitt aller benoteten Module des Fachs nach CP gewichtet, ohne die Abschlussarbeit";

export const ISLAMISCHE_RELIGIONSLEHRE_RULES: readonly StudyRules[] = [
  bedSubject({
    catalogId: "bed-islamische-religionslehre-po2020",
    po: { name: "PO 2020", from: "WS 2020/21", until: null, sources: [BED_2020("Art. 2 S. 2", "S. 105")] },
    procedure: "bed2015-zith",
    languages: LANGUAGES,
    admission: {
      wording: "Bei einer Arbeit in Islamischer Religionslehre: alle Module, die bis zum 5. Semester vorgesehen sind",
      sources: [BED("§ 6", "S. 544 f."), BED_2020("BT § 6 (geändert)", "S. 105")],
    },
    grade: { wording: GRADE, sources: [BED("§ 8", "S. 545")] },
    additional: inAdvance(
      18,
      "nur zwei der Module ISL-M.Ed.-2, ISL-M.Ed.-3 und ISL-M.Ed.-4 vorab",
      BED_2020("BT § 3 Abs. 3 (neu)", "S. 340"),
    ),
  }),
  medSubject({
    catalogId: "med-islamische-religionslehre-po2020",
    po: { name: "PO 2020", from: "WS 2020/21", until: null, sources: [MED_2020("Art. 2 S. 2", "S. 110")] },
    procedure: "med2018-zith",
    languages: LANGUAGES,
    admission: {
      wording:
        "Bei einer Arbeit in Islamischer Religionslehre: alle Module, die bis zum 3. Semester vorgesehen sind, und das bestandene Schulpraxissemester",
      sources: [MED("§ 6", "S. 892")],
    },
    grade: { wording: GRADE, sources: [MED("§ 8", "S. 892")] },
  }),
];
