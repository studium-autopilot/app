/**
 * The rules of the Lehramt subject Naturwissenschaft und Technik (Fachbereich Physik) over the whole study: B.Ed. and M.Ed. as
 * amended in 2025 for a start from WS 2025/26, and as they were before for students who began earlier (B.Ed. until 30.09.2031, M.Ed.
 * until 30.09.2029). Read 29.12.2026 in the cumulated ordinances of 05.08.2026; each value with its paragraph and page.
 */
import type { StudyRules } from "../types";
import { bedSubject, bt, inAdvance, medSubject } from "./lehramtPart";

const BED = bt("BT B.Ed. NwT 2015", 2015);
const BED_2020 = bt("BT B.Ed. NwT (Änderung 2020)", 2020);
const BED_2025 = bt("BT B.Ed. NwT (Änderung 2025)", 2025);
const MED = bt("BT M.Ed. NwT 2018", 2018);
const MED_2025 = bt("BT M.Ed. NwT (Änderung 2025)", 2025);
const GRADE = "Fachnote: Schnitt aller benoteten Module des Fachs nach ECTS gewichtet, ohne die Abschlussarbeit";
// PO 2015: § 3's table has BNWT07 in the 4th semester, the handbook's plan (and so the catalog's) in the 6th: named, not counted.
const BED_2015_ADMISSION = {
  wording:
    "Bei einer Arbeit in NwT: BNWT05, BNWT06, BNWT07 und drei aus BNWT01 bis BNWT04; laut Modulhandbuch auch BNWT08",
  sources: [
    BED("§ 6", "S. 566"),
    BED("§ 3 Abs. 2", "S. 565"),
    {
      doc: "Modulhandbuch Lehramt NwT 2021",
      ref: "BA",
      page: "S. 11",
      kind: "handbook" as const,
      url: "https://uni-tuebingen.de/fakultaeten/mathematisch-naturwissenschaftliche-fakultaet/fachbereiche/physik/studium/studiengaenge/bed-naturwissenschaft-und-technik-lehramt-gymnasium/",
    },
  ],
};

export const NWT_RULES: readonly StudyRules[] = [
  bedSubject({
    catalogId: "bed-nwt-po2025",
    procedure: "bed2015-mnf",
    po: { name: "PO 2025", from: "WS 2025/26", until: null, sources: [BED_2025("Art. 2 S. 2", "S. 185")] },
    admission: {
      wording: "Bei einer Arbeit in NwT: alle Module, die bis zum 4. Semester vorgesehen sind",
      sources: [BED("§ 6", "S. 566")],
    },
    grade: { wording: GRADE, sources: [BED("§ 8", "S. 567")] },
    additional: inAdvance(9, "nur MNWT02 des M.Ed. vorab", BED_2025("BT § 3 Abs. 3", "S. 184")),
  }),
  bedSubject({
    catalogId: "bed-nwt-po2015",
    procedure: "bed2015-mnf",
    po: {
      name: "PO 2015",
      from: "WS 2015/16",
      until: "2031-09-30",
      sources: [BED("§ 9 S. 2", "S. 567"), BED_2025("Art. 2 S. 3", "S. 185")],
    },
    admission: BED_2015_ADMISSION,
    grade: { wording: GRADE, sources: [BED("§ 8", "S. 567")] },
    additional: inAdvance(6, "nur MNWT12 des M.Ed. vorab", BED_2020("BT § 3 Abs. 3 (neu)", "S. 350")),
  }),
  medSubject({
    catalogId: "med-nwt-po2025",
    po: { name: "PO 2025", from: "WS 2025/26", until: null, sources: [MED_2025("Art. 2 S. 2", "S. 158")] },
    admission: {
      wording: "Bei einer Arbeit in NwT: MNWT01 und MNWT02, dazu das bestandene Schulpraxissemester",
      sources: [MED_2025("BT § 6", "S. 158")],
    },
    grade: { wording: GRADE, sources: [MED("§ 8", "S. 918")] },
  }),
  medSubject({
    catalogId: "med-nwt-po2018",
    po: {
      name: "PO 2018",
      from: "WS 2018/19",
      until: "2029-09-30",
      sources: [MED("§ 9 S. 2", "S. 919"), MED_2025("Art. 2 S. 3", "S. 158")],
    },
    admission: {
      wording: "Bei einer Arbeit in NwT: MNWT11 und MNWT12, dazu das bestandene Schulpraxissemester",
      sources: [MED("§ 6", "S. 918")],
    },
    grade: { wording: GRADE, sources: [MED("§ 8", "S. 918")] },
  }),
];
