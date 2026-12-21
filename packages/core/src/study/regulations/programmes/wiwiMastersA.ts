/**
 * The rules of the Fachbereich Wirtschaftswissenschaft's Master programmes over the whole study, next to their catalogs: the
 * PO, the last study semester for all exams, the track choice where it falls inside the study, thesis admission and topic round,
 * the Erasmus application, the Gesamtnote and Zusatzleistungen. Taken from the Besondere Teile, the general parts, the
 * Studienfachberatung's FAQ and the department's pages (as of 11.11.2026), each with its paragraph and page; what no source says
 * is null, never another programme's value. `cut` is null where the ordinance doesn't say whether the Gesamtnote is cut or
 * rounded (§ 35 cites § 19 Abs. 3 Satz 2, not Satz 3).
 */
import type { StudyRules } from "../types";
import { MRPO, BT_AF, BT_DS, BT_EF, BT_ECON, BT_EUECON, WEBSITE, MHB_MA } from "./wiwiSources";

export const WIWIMASTERSA: readonly StudyRules[] = [
  {
    catalogId: "msc-accounting-and-finance-po2023",
    po: { name: "PO 2023", from: "WS 2023/24", until: null, sources: [{ ...BT_AF, ref: "§ 14 S. 2", page: "S. 349" }] },
    procedure: "mrpo2021",
    allExamsBy: {
      studySemester: 6,
      wording: "1 Semester später, wer fehlende Bachelor-ECTS nachholt",
      sources: [
        { ...BT_AF, ref: "§ 11 Abs. 1 S. 1", page: "PDF-S. 5" },
        { ...BT_AF, ref: "§ 11 Abs. 1 S. 2", page: "PDF-S. 5" },
      ],
    },
    trackChoice: null,
    thesis: {
      admission: {
        wording: "Mindestens 30 ECTS aus den Grundlagenbereichen, dem Vertiefungsbereich und Advanced Topics",
        ects: 30,
        sources: [
          { ...BT_AF, ref: "§ 10", page: "PDF-S. 4" },
          { ...MHB_MA, ref: "Studienplan M.Sc. Accounting and Finance", page: "PDF-S. 6" },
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
        { ...BT_AF, ref: "§ 12 Abs. 1", page: "PDF-S. 5" },
        { ...BT_AF, ref: "§ 12 Abs. 2", page: "PDF-S. 5" },
        { ...MRPO, ref: "§ 35 Abs. 2 S. 2", page: "S. 131" },
      ],
    },
    additional: {
      maxEcts: 30,
      sources: [
        { ...BT_AF, ref: "§ 3 Abs. 3", page: "PDF-S. 2" },
        { ...MRPO, ref: "§ 2 Abs. 5 S. 2", page: "S. 115" },
      ],
    },
  },
  {
    catalogId: "msc-data-science-in-business-and-economics-po2023",
    po: { name: "PO 2023", from: "WS 2023/24", until: null, sources: [{ ...BT_DS, ref: "§ 14 S. 2", page: "S. 355" }] },
    procedure: "mrpo2021",
    allExamsBy: {
      studySemester: 7,
      sources: [
        { ...BT_DS, ref: "§ 11 S. 1", page: "PDF-S. 5" },
        { ...BT_DS, ref: "§ 11 S. 2", page: "PDF-S. 5" },
      ],
    },
    trackChoice: null,
    thesis: {
      admission: {
        wording: "Mindestens 30 ECTS aus den Modulen der Modultabelle, ohne Wahlbereich",
        ects: 30,
        sources: [{ ...BT_DS, ref: "§ 10", page: "PDF-S. 5" }],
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
      wording: "Schnitt aller benoteten Module nach ECTS gewichtet",
      decimals: 2,
      cut: null,
      sources: [
        { ...BT_DS, ref: "§ 12", page: "PDF-S. 5" },
        { ...MRPO, ref: "§ 35 Abs. 2 S. 2", page: "S. 131" },
        { ...MRPO, ref: "§ 19 Abs. 3 S. 3", page: "S. 123" },
      ],
    },
    additional: {
      maxEcts: 30,
      sources: [
        { ...BT_DS, ref: "§ 3 Abs. 3", page: "PDF-S. 2" },
        { ...MRPO, ref: "§ 2 Abs. 5 S. 2", page: "S. 115" },
      ],
    },
  },
  {
    catalogId: "msc-economics-and-finance-po2023",
    po: { name: "PO 2023", from: "WS 2023/24", until: null, sources: [{ ...BT_EF, ref: "§ 14 S. 2", page: "S. 371" }] },
    procedure: "mrpo2021",
    allExamsBy: {
      studySemester: 7,
      sources: [
        { ...BT_EF, ref: "§ 11 S. 1", page: "PDF-S. 5" },
        { ...BT_EF, ref: "§ 11 S. 2", page: "PDF-S. 5" },
      ],
    },
    trackChoice: null,
    thesis: {
      admission: {
        wording: "Mindestens 27 ECTS aus den Modulen der Modultabelle, ohne Free Elective Studies",
        ects: 27,
        sources: [{ ...BT_EF, ref: "§ 10", page: "PDF-S. 5" }],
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
      wording: "Schnitt aller benoteten Module nach ECTS gewichtet",
      decimals: 2,
      cut: null,
      sources: [
        { ...BT_EF, ref: "§ 12", page: "PDF-S. 5" },
        { ...MRPO, ref: "§ 35 Abs. 2 S. 2", page: "S. 131" },
        { ...MRPO, ref: "§ 19 Abs. 3 S. 3", page: "S. 123" },
      ],
    },
    additional: {
      maxEcts: 30,
      sources: [
        { ...BT_EF, ref: "§ 3 Abs. 3", page: "PDF-S. 2" },
        { ...MRPO, ref: "§ 2 Abs. 5 S. 2", page: "S. 115" },
      ],
    },
  },
  {
    catalogId: "msc-economics-po2023",
    po: {
      name: "PO 2023",
      from: "WS 2023/24",
      until: null,
      sources: [{ ...BT_ECON, ref: "§ 24 S. 2", page: "S. 366" }],
    },
    procedure: "mrpo2021",
    allExamsBy: {
      studySemester: 7,
      sources: [
        { ...BT_ECON, ref: "§ 16 S. 1", page: "PDF-S. 9" },
        { ...BT_ECON, ref: "§ 16 S. 2", page: "PDF-S. 9" },
      ],
    },
    trackChoice: null,
    thesis: {
      admission: {
        wording: "Mindestens 30 ECTS aus den Modulen der Modultabellen, ohne Free Elective Studies",
        ects: 30,
        sources: [
          { ...BT_ECON, ref: "§ 15", page: "PDF-S. 9" },
          { ...MHB_MA, ref: "Curriculum M.Sc. Economics", page: "PDF-S. 19" },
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
      wording: "Schnitt aller benoteten Module nach ECTS gewichtet",
      decimals: 2,
      cut: null,
      sources: [
        { ...BT_ECON, ref: "§ 17", page: "PDF-S. 9" },
        { ...MRPO, ref: "§ 35 Abs. 2 S. 2", page: "S. 131" },
        { ...MRPO, ref: "§ 19 Abs. 3 S. 3", page: "S. 123" },
      ],
    },
    additional: {
      maxEcts: 30,
      sources: [
        { ...BT_ECON, ref: "§ 3 Abs. 3", page: "PDF-S. 3" },
        { ...MRPO, ref: "§ 2 Abs. 5 S. 2", page: "S. 115" },
      ],
    },
  },
  {
    catalogId: "msc-european-economics-po2023",
    po: {
      name: "PO 2023",
      from: "WS 2023/24",
      until: null,
      sources: [{ ...BT_EUECON, ref: "§ 21 S. 2", page: "S. 381" }],
    },
    procedure: "mrpo2021",
    allExamsBy: {
      studySemester: 7,
      sources: [
        { ...BT_EUECON, ref: "§ 13 S. 1", page: "PDF-S. 6" },
        { ...BT_EUECON, ref: "§ 13 S. 2", page: "PDF-S. 6" },
      ],
    },
    trackChoice: null,
    thesis: {
      admission: {
        wording: "Mindestens 30 ECTS aus den Bereichen der Modultabelle deiner Variante",
        ects: 30,
        sources: [{ ...BT_EUECON, ref: "§ 12", page: "PDF-S. 6" }],
      },
      allocation: null,
    },
    abroadApplication: null,
    grade: {
      wording: "Schnitt aller benoteten Module nach ECTS gewichtet",
      decimals: 2,
      cut: null,
      sources: [
        { ...BT_EUECON, ref: "§ 14", page: "PDF-S. 7" },
        { ...MRPO, ref: "§ 35 Abs. 2 S. 2", page: "S. 131" },
        { ...MRPO, ref: "§ 19 Abs. 3 S. 3", page: "S. 123" },
      ],
    },
    additional: {
      maxEcts: 30,
      sources: [
        { ...BT_EUECON, ref: "§ 3 Abs. 3", page: "PDF-S. 3" },
        { ...MRPO, ref: "§ 2 Abs. 5 S. 2", page: "S. 115" },
      ],
    },
  },
];
