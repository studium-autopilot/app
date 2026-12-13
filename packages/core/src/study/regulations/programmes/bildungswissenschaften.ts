/**
 * The rules of the Lehramt Gymnasium's Bildungswissenschaften over the whole study, next to their part catalogs: B.Ed. (Besonderer
 * Teil I, 2015) and M.Ed. (Besonderer Teil I, 2018). The degree's Gesamtnote comes from the frame (`catalog/frames/lehramt.ts`); the
 * grade here is the Bildungswissenschaften' Abschlussnote. Each rule with its paragraph and the page of the Amtliche
 * Bekanntmachungen (read 13.12.2026); what no source says is null.
 */
import type { StudyRules } from "../types";

const AMTLBEK = "https://uni-tuebingen.de/einrichtungen/verwaltung/i-universitaetsentwicklung-struktur-und-recht/abteilung-3-recht/amtliche-bekanntmachungen/";

const AT_BED = { doc: "AT B.Ed. 2015", kind: "ordinance" as const, url: `${AMTLBEK}2015/` };
const AT_MED = { doc: "AT M.Ed. 2018", kind: "ordinance" as const, url: `${AMTLBEK}2018/` };
const BT_BED = { doc: "BT B.Ed. Bildungswissenschaften", kind: "ordinance" as const, url: `${AMTLBEK}2015/` };
const BT_BED_2020 = { doc: "BT B.Ed. Bildungswissenschaften (Änderung 2020)", kind: "ordinance" as const, url: `${AMTLBEK}2020/` };
const BT_IV = { doc: "BT IV B.Ed. Vorleistungen Masterstudium", kind: "ordinance" as const, url: `${AMTLBEK}2020/` };
const BT_MED = { doc: "BT M.Ed. Bildungswissenschaften", kind: "ordinance" as const, url: `${AMTLBEK}2018/` };
const BT_MED_2020 = { doc: "BT M.Ed. Bildungswissenschaften (Änderung 2020)", kind: "ordinance" as const, url: `${AMTLBEK}2020/` };

export const BILDUNGSWISSENSCHAFTEN_RULES: readonly StudyRules[] = [
  {
    catalogId: "bed-bildungswissenschaften-po2015",
    po: { name: "PO 2015", from: "WS 2015/16", until: null, sources: [{ ...BT_BED, ref: "§ 8 S. 2", page: "S. 495" }] },
    procedure: "bed2015",
    allExamsBy: {
      studySemester: 12,
      wording: "Wer die Frist in den Bildungswissenschaften überschreitet, verliert den Prüfungsanspruch für den ganzen B.Ed.",
      sources: [{ ...AT_BED, ref: "§ 8a S. 1", page: "S. 478" }, { ...AT_BED, ref: "§ 8a S. 2", page: "S. 478" }],
    },
    trackChoice: null,
    // No Bachelorarbeit in the Bildungswissenschaften (BT § 6, S. 495).
    thesis: null,
    abroadApplication: null,
    grade: {
      wording: "Abschlussnote: Schnitt von Bildungswissenschaft I und II nach ECTS gewichtet",
      decimals: 1,
      cut: true,
      sources: [{ ...BT_BED, ref: "§ 7 S. 1", page: "S. 495" }, { ...BT_BED, ref: "§ 7 S. 2", page: "S. 495" }, { ...AT_BED, ref: "§ 14 Abs. 3 S. 2", page: "S. 482" }],
    },
    additional: {
      maxEcts: 24,
      wording: "nur Module des M.Ed. vorab (BWS-ME 2 bis 6), ab 150 CP, über beide Fächer und die Bildungswissenschaften zusammen",
      sources: [{ ...BT_BED_2020, ref: "§ 3 Abs. 3", page: "S. 320 f." }, { ...BT_IV, ref: "§ 1 Abs. 2", page: "S. 366" }],
    },
  },
  {
    catalogId: "med-bildungswissenschaften-po2018",
    // The 2020 amendment's table holds for every student since 30.09.2023 (its Art. 2 S. 3 and 5).
    po: {
      name: "PO 2018",
      from: "WS 2018/19",
      until: null,
      sources: [{ ...BT_MED, ref: "§ 9 S. 2", page: "S. 833" }, { ...BT_MED_2020, ref: "Art. 2 S. 2 bis 5", page: "S. 111 f." }],
    },
    procedure: "med2018",
    allExamsBy: {
      studySemester: 8,
      wording: "Ohne das Schulpraxissemester; wer die Frist in den Bildungswissenschaften überschreitet, verliert den Prüfungsanspruch für den ganzen M.Ed.",
      sources: [{ ...AT_MED, ref: "§ 8a S. 1", page: "S. 807" }, { ...AT_MED, ref: "§ 8a S. 2", page: "S. 807" }],
    },
    trackChoice: null,
    thesis: {
      admission: {
        wording: "Bestandenes Schulpraxissemester; bei einer Arbeit im Bereich Sprachliche Heterogenität auch mindestens 6 CP dieses Bereichs in BWS-ME 6",
        ects: null,
        sources: [{ ...AT_MED, ref: "§ 15 S. 1 Nr. 4 und 5", page: "S. 812" }, { ...BT_MED_2020, ref: "§ 6", page: "S. 111 f." }],
      },
      allocation: null,
    },
    abroadApplication: null,
    grade: {
      wording: "Abschlussnote: Schnitt der benoteten Module BWS-ME 2 bis 5 nach ECTS gewichtet, ohne die Masterarbeit",
      decimals: 1,
      cut: true,
      sources: [{ ...BT_MED, ref: "§ 8 S. 1", page: "S. 832 f." }, { ...BT_MED, ref: "§ 8 S. 2", page: "S. 833" }, { ...AT_MED, ref: "§ 21 Abs. 2", page: "S. 817" }],
    },
    additional: { maxEcts: 21, wording: "über beide Fächer und die Bildungswissenschaften zusammen", sources: [{ ...AT_MED, ref: "§ 1 Abs. 4 S. 4", page: "S. 797" }] },
  },
];
