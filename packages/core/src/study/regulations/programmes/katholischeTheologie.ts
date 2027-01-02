/**
 * The rules of the Lehramt subject Katholische Theologie over the whole study: B.Ed. under the Besonderer Teil of 2015 as amended in
 * 2019 (admission) and 2020 (modules in advance), M.Ed. under that of 2018. Read 29.12.2026 in the cumulated ordinances of
 * 05.08.2026; each value with its paragraph and page.
 */
import type { StudyRules } from "../types";
import { bedSubject, bt, inAdvance, medSubject } from "./lehramtPart";

const BED = bt("BT B.Ed. Katholische Theologie 2015", 2015);
const BED_2019 = bt("BT B.Ed. Katholische Theologie (Änderung 2019)", 2019);
const BED_2020 = bt("BT B.Ed. Katholische Theologie (Änderung 2020)", 2020);
const MED = bt("BT M.Ed. Katholische Theologie 2018", 2018);
const LANGUAGES = {
  wording:
    "wer Latein oder (Bibel-)Griechisch nicht mit dem Reifezeugnis nachweist, bis zu 2 Semester je Sprache später; darüber entscheidet der Allgemeine Prüfungsausschuss",
  ref: "§ 1 Abs. 8 S. 1, 3 und 4",
};
const GRADE = "Fachnote: Schnitt aller benoteten Module des Fachs nach CP gewichtet, ohne die Abschlussarbeit";

export const KATHOLISCHE_THEOLOGIE_RULES: readonly StudyRules[] = [
  bedSubject({
    catalogId: "bed-katholische-theologie-po2015",
    po: { name: "PO 2015", from: "WS 2015/16", until: null, sources: [BED("§ 9 S. 2", "S. 555")] },
    languages: LANGUAGES,
    admission: {
      wording:
        "Bei einer Arbeit in Katholischer Theologie: LOS 1 bis LOS 4, Latein und (Bibel-)Griechisch und in der Regel 42 CP aus LHS 1 bis LHS 6",
      sources: [BED_2019("BT § 6 (neu)", "S. 542")],
    },
    grade: { wording: GRADE, sources: [BED("§ 8", "S. 555")] },
    additional: inAdvance(18, "nur LMS 2 und LMS 3 des M.Ed. vorab", BED_2020("BT § 3 Abs. 4 (neu)", "S. 344")),
  }),
  medSubject({
    catalogId: "med-katholische-theologie-po2018",
    po: { name: "PO 2018", from: "WS 2018/19", until: null, sources: [MED("§ 9 S. 2", "S. 903")] },
    languages: LANGUAGES,
    admission: {
      wording:
        "Bei einer Arbeit in Katholischer Theologie: LMS 1, LMS 2 und LMS 3 oder LMS 4, dazu das bestandene Schulpraxissemester",
      sources: [MED("§ 6", "S. 903")],
    },
    grade: { wording: GRADE, sources: [MED("§ 8", "S. 903")] },
  }),
];
