/**
 * The rules of the Lehramt Gymnasium's subject Englisch over the whole study, next to its part catalogs: B.Ed. (Besonderer Teil
 * II 5, PO 2022, and PO 2015 for those who stay under it) and M.Ed. (Besonderer Teil II 5, 2018). The degree's Gesamtnote comes
 * from the frame (`catalog/frames/lehramt.ts`); the grade here is the subject's Abschlussnote. Each rule with its paragraph and the
 * page of the Amtliche Bekanntmachungen (read 13.12.2026); what no source says is null.
 */
import type { StudyRules } from "../types";

const AMTLBEK = "https://uni-tuebingen.de/einrichtungen/verwaltung/i-universitaetsentwicklung-struktur-und-recht/abteilung-3-recht/amtliche-bekanntmachungen/";

const AT_BED = { doc: "AT B.Ed. 2015", kind: "ordinance" as const, url: `${AMTLBEK}2015/` };
const AT_MED = { doc: "AT M.Ed. 2018", kind: "ordinance" as const, url: `${AMTLBEK}2018/` };
const BT_BED = { doc: "BT B.Ed. Englisch 2022", kind: "ordinance" as const, url: `${AMTLBEK}2022/` };
const BT_BED_2015 = { doc: "BT B.Ed. Englisch 2015", kind: "ordinance" as const, url: `${AMTLBEK}2015/` };
const BT_BED_2015_2020 = { doc: "BT B.Ed. Englisch 2015 (Änderung 2020)", kind: "ordinance" as const, url: `${AMTLBEK}2020/` };
const BT_MED = { doc: "BT M.Ed. Englisch", kind: "ordinance" as const, url: `${AMTLBEK}2018/` };

const BED_DEADLINE = { studySemester: 12, sources: [{ ...AT_BED, ref: "§ 8a S. 1", page: "S. 478" }, { ...AT_BED, ref: "§ 8a S. 2", page: "S. 478" }] };
const BED_THESIS_WORDING = "Bei einer Arbeit in Englisch: die CP des höchsten Moduls des Bereichs, in dem die Arbeit angesiedelt ist; sie wird auf Englisch geschrieben";

export const ENGLISCH_LEHRAMT_RULES: readonly StudyRules[] = [
  {
    catalogId: "bed-englisch-po2022",
    po: { name: "PO 2022", from: "WS 2022/23", until: null, sources: [{ ...BT_BED, ref: "§ 9 S. 2", page: "S. 777" }] },
    procedure: "bed2015",
    allExamsBy: BED_DEADLINE,
    trackChoice: null,
    thesis: {
      admission: { wording: BED_THESIS_WORDING, ects: null, sources: [{ ...BT_BED, ref: "§ 6", page: "S. 776" }, { ...BT_BED, ref: "§ 7 S. 2", page: "S. 776" }, { ...AT_BED, ref: "§ 15 Nr. 3", page: "S. 483" }] },
      allocation: null,
    },
    abroadApplication: null,
    grade: {
      wording: "Fachnote: Schnitt von ENG_BE_2, 5, 7, 9, 10 und 11 nach ECTS gewichtet",
      decimals: 1,
      cut: true,
      sources: [{ ...BT_BED, ref: "§ 8", page: "S. 777" }, { ...AT_BED, ref: "§ 14 Abs. 3 S. 2", page: "S. 482" }],
    },
    additional: { maxEcts: 16, wording: "nur ENG_ME_1 und ENG_ME_2 des M.Ed. vorab, ab 150 CP", sources: [{ ...BT_BED, ref: "§ 3 Abs. 3", page: "S. 775" }] },
  },
  {
    catalogId: "bed-englisch-po2015",
    po: {
      name: "PO 2015",
      from: "WS 2015/16",
      until: "2028-03-31",
      sources: [{ ...BT_BED_2015, ref: "§ 9 S. 2", page: "S. 511" }, { ...BT_BED, ref: "§ 9 S. 3", page: "S. 777" }],
    },
    procedure: "bed2015",
    allExamsBy: BED_DEADLINE,
    trackChoice: null,
    thesis: {
      admission: { wording: BED_THESIS_WORDING, ects: null, sources: [{ ...BT_BED_2015, ref: "§ 6", page: "S. 510" }, { ...AT_BED, ref: "§ 15 Nr. 3", page: "S. 483" }] },
      allocation: null,
    },
    abroadApplication: null,
    grade: {
      wording: "Fachnote: Schnitt von ENG_BE_2, 5, 7, 9 und 10 nach ECTS gewichtet",
      decimals: 1,
      cut: true,
      sources: [{ ...BT_BED_2015, ref: "§ 8 S. 1", page: "S. 511" }, { ...BT_BED_2015, ref: "§ 8 S. 3", page: "S. 511" }, { ...AT_BED, ref: "§ 14 Abs. 3 S. 2", page: "S. 482" }],
    },
    additional: { maxEcts: 16, wording: "nur ENG_ME_1 und ENG_ME_2 des M.Ed. vorab, ab 150 CP", sources: [{ ...BT_BED_2015_2020, ref: "§ 3 Abs. 3", page: "S. 329" }] },
  },
  {
    catalogId: "med-englisch-po2018",
    po: { name: "PO 2018", from: "WS 2018/19", until: null, sources: [{ ...BT_MED, ref: "§ 9 S. 2", page: "S. 853" }] },
    procedure: "med2018",
    allExamsBy: { studySemester: 8, sources: [{ ...AT_MED, ref: "§ 8a S. 1", page: "S. 807" }, { ...AT_MED, ref: "§ 8a S. 2", page: "S. 807" }] },
    trackChoice: null,
    thesis: {
      admission: {
        wording: "Bei einer Arbeit in Englisch: die CP von ENG_ME_1, ENG_ME_2 oder ENG_ME_4, je nach Bereich der Arbeit, und das bestandene Schulpraxissemester; sie wird auf Englisch geschrieben",
        ects: null,
        sources: [{ ...BT_MED, ref: "§ 6", page: "S. 852" }, { ...BT_MED, ref: "§ 7 S. 2", page: "S. 852" }, { ...AT_MED, ref: "§ 15 S. 1 Nr. 4 und 5", page: "S. 812" }],
      },
      allocation: null,
    },
    abroadApplication: null,
    grade: {
      wording: "Fachnote: Schnitt von ENG_ME_1 bis 4 nach ECTS gewichtet, ohne die Masterarbeit",
      decimals: 1,
      cut: true,
      sources: [{ ...BT_MED, ref: "§ 8 S. 1", page: "S. 853" }, { ...BT_MED, ref: "§ 8 S. 2", page: "S. 853" }, { ...AT_MED, ref: "§ 21 Abs. 2", page: "S. 817" }],
    },
    additional: { maxEcts: 21, wording: "über beide Fächer und die Bildungswissenschaften zusammen", sources: [{ ...AT_MED, ref: "§ 1 Abs. 4 S. 4", page: "S. 797" }] },
  },
];
