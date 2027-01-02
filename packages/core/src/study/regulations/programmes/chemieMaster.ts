/**
 * The rules of the Fachbereich Chemie's M.Sc. Chemie over the whole study, next to its catalogs: PO 2025 (MRPO 2021) and PO 2012
 * (its own AT, as amended 2016, until 31.10.2028). Each with its paragraph and page of the Amtliche Bekanntmachungen (read
 * 02.01.2027); what no source says is null.
 */
import type { StudyRules } from "../types";
import {
  AENDS_CHEMIE_MSC_2016,
  AT_CHEMIE_MSC_2012,
  BT_CHEMIE_MSC_2012,
  BT_CHEMIE_MSC_2025,
  MRPO,
} from "./mathnatSources";

const ADMISSION =
  "Die Prüfungen der zwei Haupt- und der zwei Neben-Module, die drei Praktikums-Module und die Zusatzqualifikationen";

export const CHEMIE_MASTER_RULES: readonly StudyRules[] = [
  {
    catalogId: "msc-chemie-po2025",
    po: {
      name: "PO 2025",
      from: "SS 2025",
      until: null,
      sources: [{ ...BT_CHEMIE_MSC_2025, ref: "§ 15 S. 2", page: "S. 19" }],
    },
    procedure: "mrpo2021-uni",
    allExamsBy: { studySemester: 8, sources: [{ ...BT_CHEMIE_MSC_2025, ref: "§ 12", page: "S. 18" }] },
    trackChoice: null,
    thesis: {
      admission: { wording: ADMISSION, ects: null, sources: [{ ...BT_CHEMIE_MSC_2025, ref: "§ 11", page: "S. 18" }] },
      allocation: null,
    },
    abroadApplication: null,
    grade: {
      wording: "Schnitt aller benoteten Module nach CP gewichtet",
      decimals: 2,
      cut: null,
      sources: [
        { ...BT_CHEMIE_MSC_2025, ref: "§ 14", page: "S. 19" },
        { ...MRPO, ref: "§ 35 Abs. 2 S. 2", page: "S. 131" },
      ],
    },
    additional: {
      maxEcts: 0,
      wording: "Der BT sieht keine zusätzlichen CP vor",
      sources: [{ ...MRPO, ref: "§ 2 Abs. 5", page: "S. 115" }],
    },
  },
  {
    catalogId: "msc-chemie-po2012",
    po: {
      name: "PO 2012",
      from: "WS 2012/13",
      until: "2028-10-31",
      sources: [
        { ...BT_CHEMIE_MSC_2012, ref: "§ 11 S. 2", page: "S. 356" },
        { ...BT_CHEMIE_MSC_2025, ref: "§ 15 S. 3", page: "S. 19" },
      ],
    },
    procedure: "chemie-msc-at2012",
    allExamsBy: null,
    trackChoice: null,
    thesis: {
      admission: {
        wording: ADMISSION,
        ects: null,
        sources: [{ ...AENDS_CHEMIE_MSC_2016, ref: "Art. 1 Nr. 12 (§ 8 BT)", page: "S. 134" }],
      },
      allocation: null,
    },
    abroadApplication: null,
    grade: {
      wording: "Schnitt aller benoteten Module nach CP gewichtet, ohne die Zusatzqualifikationen",
      decimals: 2,
      cut: true,
      sources: [
        { ...AENDS_CHEMIE_MSC_2016, ref: "Art. 1 Nr. 13 (§ 10 BT)", page: "S. 135" },
        { ...AT_CHEMIE_MSC_2012, ref: "§ 21 Abs. 2 mit § 14 Abs. 3 S. 2", page: "S. 347 f., 343" },
      ],
    },
    additional: null,
  },
];
