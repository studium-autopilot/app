/**
 * The rules of the Fachbereich Wirtschaftswissenschaft's Master programmes over the whole study, next to their catalogs: the
 * PO, the last study semester for all exams, the track choice where it falls inside the study, thesis admission and topic round,
 * the Erasmus application, the Gesamtnote and Zusatzleistungen. Taken from the Besondere Teile, the general parts, the
 * Studienfachberatung's FAQ and the department's pages (as of 11.11.2026), each with its paragraph and page; what no source says
 * is null, never another programme's value. `cut` is null where the ordinance doesn't say whether the Gesamtnote is cut or
 * rounded (§ 35 cites § 19 Abs. 3 Satz 2, not Satz 3).
 */
import type { StudyRules } from "../types";
import { MRPO, BT_EUMGMT, BT_GM, BT_IB, BT_ME, BT_QDS, WEBSITE, MHB_MA } from "./wiwiSources";

export const WIWIMASTERSB: readonly StudyRules[] = [
  {
    catalogId: "msc-european-management-po2023",
    po: {
      name: "PO 2023",
      from: "WS 2023/24",
      until: null,
      sources: [{ ...BT_EUMGMT, ref: "§ 21 S. 2", page: "S. 389" }],
    },
    procedure: "mrpo2021",
    allExamsBy: {
      studySemester: 7,
      sources: [
        { ...BT_EUMGMT, ref: "§ 13 S. 1", page: "PDF-S. 7" },
        { ...BT_EUMGMT, ref: "§ 13 S. 2", page: "PDF-S. 7" },
      ],
    },
    trackChoice: null,
    thesis: {
      admission: {
        wording: "Mindestens 30 ECTS aus den Bereichen der Modultabelle",
        ects: 30,
        sources: [{ ...BT_EUMGMT, ref: "§ 12", page: "PDF-S. 6" }],
      },
      allocation: null,
    },
    abroadApplication: null,
    grade: {
      wording: "Schnitt aller benoteten Module nach ECTS gewichtet",
      decimals: 2,
      cut: null,
      sources: [
        { ...BT_EUMGMT, ref: "§ 14", page: "PDF-S. 7" },
        { ...MRPO, ref: "§ 35 Abs. 2 S. 2", page: "S. 131" },
        { ...MRPO, ref: "§ 19 Abs. 3 S. 3", page: "S. 123" },
      ],
    },
    additional: {
      maxEcts: 30,
      sources: [
        { ...BT_EUMGMT, ref: "§ 3 Abs. 3", page: "PDF-S. 3" },
        { ...MRPO, ref: "§ 2 Abs. 5 S. 2", page: "S. 115" },
      ],
    },
  },
  {
    catalogId: "msc-general-management-po2023",
    po: { name: "PO 2023", from: "WS 2023/24", until: null, sources: [{ ...BT_GM, ref: "§ 14 S. 2", page: "S. 395" }] },
    procedure: "mrpo2021",
    allExamsBy: {
      studySemester: 6,
      wording: "1 Semester später, wer fehlende Bachelor-ECTS nachholt",
      sources: [
        { ...BT_GM, ref: "§ 11 Abs. 1 S. 1", page: "PDF-S. 5" },
        { ...BT_GM, ref: "§ 11 Abs. 1 S. 2", page: "PDF-S. 5" },
      ],
    },
    trackChoice: null,
    thesis: {
      admission: {
        wording: "Mindestens 30 ECTS aus Modulen außerhalb des Wahlbereichs",
        ects: 30,
        sources: [
          { ...BT_GM, ref: "§ 10", page: "PDF-S. 5" },
          { ...MHB_MA, ref: "Studienplan M.Sc. General Management, Masterarbeit", page: "PDF-S. 58" },
        ],
      },
      allocation: null,
    },
    abroadApplication: {
      studySemester: 1,
      months: [11],
      wording: "Erasmus: Bewerbung beim Fachbereich über ILIAS, mit fünf Wunschhochschulen",
      sources: [{ ...WEBSITE, ref: "Bewerbung um einen Studienplatz" }],
    },
    grade: {
      wording: "Schnitt aller benoteten Module nach ECTS gewichtet, ohne Module für fehlende Bachelor-ECTS",
      decimals: 2,
      cut: null,
      sources: [
        { ...BT_GM, ref: "§ 12 Abs. 1", page: "PDF-S. 5" },
        { ...MRPO, ref: "§ 35 Abs. 2 S. 2", page: "S. 131" },
        { ...MRPO, ref: "§ 19 Abs. 3 S. 3", page: "S. 123" },
      ],
    },
    additional: {
      maxEcts: 30,
      sources: [
        { ...BT_GM, ref: "§ 3 Abs. 3", page: "PDF-S. 2" },
        { ...MRPO, ref: "§ 2 Abs. 5 S. 2", page: "S. 115" },
      ],
    },
  },
  {
    catalogId: "msc-international-business-po2023",
    po: { name: "PO 2023", from: "WS 2023/24", until: null, sources: [{ ...BT_IB, ref: "§ 22 S. 2", page: "S. 404" }] },
    procedure: "mrpo2021",
    allExamsBy: {
      studySemester: 7,
      sources: [
        { ...BT_IB, ref: "§ 14 S. 1", page: "PDF-S. 8" },
        { ...BT_IB, ref: "§ 14 S. 2", page: "PDF-S. 8" },
      ],
    },
    trackChoice: null,
    thesis: {
      admission: {
        wording: "Mindestens 30 ECTS aus Modulen außerhalb des Wahlbereichs",
        ects: 30,
        sources: [
          { ...BT_IB, ref: "§ 13", page: "PDF-S. 8" },
          { ...MHB_MA, ref: "Studienplan M.Sc. International Business", page: "PDF-S. 69" },
        ],
      },
      allocation: null,
    },
    abroadApplication: null,
    grade: {
      wording: "Schnitt aller benoteten Module nach ECTS gewichtet",
      decimals: 2,
      cut: null,
      sources: [
        { ...BT_IB, ref: "§ 15", page: "PDF-S. 8" },
        { ...MRPO, ref: "§ 35 Abs. 2 S. 2", page: "S. 131" },
        { ...MRPO, ref: "§ 19 Abs. 3 S. 3", page: "S. 123" },
      ],
    },
    additional: {
      maxEcts: 30,
      sources: [
        { ...BT_IB, ref: "§ 3 Abs. 3", page: "PDF-S. 3" },
        { ...MRPO, ref: "§ 2 Abs. 5 S. 2", page: "S. 115" },
      ],
    },
  },
  {
    catalogId: "msc-management-and-economics-po2023",
    po: { name: "PO 2023", from: "WS 2023/24", until: null, sources: [{ ...BT_ME, ref: "§ 14 S. 2", page: "S. 411" }] },
    procedure: "mrpo2021",
    allExamsBy: {
      studySemester: 6,
      wording: "1 Semester später, wer fehlende Bachelor-ECTS nachholt",
      sources: [
        { ...BT_ME, ref: "§ 11 Abs. 1 S. 1", page: "PDF-S. 5" },
        { ...BT_ME, ref: "§ 11 Abs. 1 S. 2", page: "PDF-S. 5" },
      ],
    },
    trackChoice: null,
    thesis: {
      admission: {
        wording: "Mindestens 30 ECTS aus den Modulen der Modultabelle, ohne Free Elective Studies",
        ects: 30,
        sources: [{ ...BT_ME, ref: "§ 10", page: "PDF-S. 5" }],
      },
      allocation: null,
    },
    abroadApplication: {
      studySemester: 1,
      months: [11],
      wording: "Erasmus: Bewerbung beim Fachbereich über ILIAS, mit fünf Wunschhochschulen",
      sources: [{ ...WEBSITE, ref: "Bewerbung um einen Studienplatz" }],
    },
    grade: {
      wording: "Schnitt aller benoteten Module nach ECTS gewichtet, ohne Module für fehlende Bachelor-ECTS",
      decimals: 2,
      cut: null,
      sources: [
        { ...BT_ME, ref: "§ 12 Abs. 1", page: "PDF-S. 5" },
        { ...MRPO, ref: "§ 35 Abs. 2 S. 2", page: "S. 131" },
        { ...MRPO, ref: "§ 19 Abs. 3 S. 3", page: "S. 123" },
      ],
    },
    additional: {
      maxEcts: 30,
      sources: [
        { ...BT_ME, ref: "§ 3 Abs. 3", page: "PDF-S. 2" },
        { ...MRPO, ref: "§ 2 Abs. 5 S. 2", page: "S. 115" },
      ],
    },
  },
  {
    catalogId: "msc-quantitative-data-science-methods-po2023",
    po: { name: "PO 2023", from: "WS 2023/24", until: null, sources: [{ ...BT_QDS, ref: "§ 15 S. 2", page: "S. 22" }] },
    procedure: "mrpo2021",
    allExamsBy: {
      studySemester: 8,
      sources: [
        { ...BT_QDS, ref: "§ 11 S. 1", page: "S. 21" },
        { ...BT_QDS, ref: "§ 11 S. 2", page: "S. 21" },
      ],
    },
    trackChoice: null,
    thesis: {
      admission: { wording: "Mindestens 60 ECTS", ects: 60, sources: [{ ...BT_QDS, ref: "§ 10", page: "S. 21" }] },
      allocation: null,
    },
    abroadApplication: {
      studySemester: 1,
      months: [11],
      wording: "Erasmus: Bewerbung beim Fachbereich über ILIAS, mit fünf Wunschhochschulen",
      sources: [{ ...WEBSITE, ref: "Bewerbung um einen Studienplatz" }],
    },
    grade: {
      wording: "Schnitt aller benoteten Module nach ECTS gewichtet",
      decimals: 2,
      cut: null,
      sources: [
        { ...BT_QDS, ref: "§ 13", page: "S. 22" },
        { ...MRPO, ref: "§ 35 Abs. 2 S. 2", page: "S. 131" },
        { ...MRPO, ref: "§ 19 Abs. 3 S. 3", page: "S. 123" },
      ],
    },
    additional: {
      maxEcts: 60,
      sources: [
        { ...BT_QDS, ref: "§ 3 Abs. 3", page: "S. 18" },
        { ...MRPO, ref: "§ 2 Abs. 5 S. 2", page: "S. 115" },
      ],
    },
  },
];
