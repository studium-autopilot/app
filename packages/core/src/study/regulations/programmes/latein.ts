/**
 * The rules of the Lehramt subject Latein (Philologisches Seminar) over the whole study: B.Ed. under the Besonderer Teil of 2015,
 * M.Ed. under that of 2018. Read 29.12.2026 in the cumulated ordinances of 05.08.2026; each value with its paragraph and page.
 */
import type { StudyRules } from "../types";
import { bedSubject, bt, inAdvance, medSubject } from "./lehramtPart";

const BED = bt("BT B.Ed. Latein 2015", 2015);
const BED_2020 = bt("BT B.Ed. Latein (Änderung 2020)", 2020);
const MED = bt("BT M.Ed. Latein 2018", 2018);
const LANGUAGES = {
  wording:
    "wer Latinum oder Graecum nicht mit dem Reifezeugnis nachweist, bis zu 2 Semester je Sprache später; darüber entscheidet der Allgemeine Prüfungsausschuss",
  ref: "§ 1 Abs. 8 S. 1, 3 und 4",
};

export const LATEIN_RULES: readonly StudyRules[] = [
  bedSubject({
    catalogId: "bed-latein-po2015",
    po: { name: "PO 2015", from: "WS 2015/16", until: null, sources: [BED("§ 9 S. 2", "S. 559")] },
    languages: LANGUAGES,
    admission: {
      wording: "Bei einer Arbeit in Latein: alle Module, die bis zum 5. Semester vorgesehen sind, und Englisch auf B2",
      sources: [BED("§ 6", "S. 559")],
    },
    grade: {
      wording:
        "Fachnote: LAT-BE-5 einfach, LAT-BE-6 und LAT-BE-7 doppelt; die übrigen Module sind unbenotet; ohne die Bachelorarbeit",
      sources: [BED("§ 8", "S. 559")],
    },
    additional: inAdvance(
      24,
      "nur LAT-ME-FD, LAT-ME-1 und LAT-ME-2 des M.Ed. vorab",
      BED_2020("BT § 3 Abs. 3 (neu)", "S. 346"),
    ),
  }),
  medSubject({
    catalogId: "med-latein-po2018",
    po: { name: "PO 2018", from: "WS 2018/19", until: null, sources: [MED("§ 9 S. 2", "S. 908")] },
    languages: LANGUAGES,
    admission: {
      wording:
        "Bei einer Arbeit in Latein: alle Module, die bis zum 3. Semester vorgesehen sind, Englisch auf B2 und das bestandene Schulpraxissemester",
      sources: [MED("§ 6", "S. 907")],
    },
    grade: {
      wording: "Fachnote: LAT-ME-1 und LAT-ME-2 zählen je 11 CP, LAT-ME-FD 6 CP; ohne die Masterarbeit",
      sources: [MED("§ 8 S. 3", "S. 908")],
    },
  }),
];
