/**
 * The rules of the Fachbereich Wirtschaftswissenschaft's Bachelor, Nebenfach and Lehramt programmes over the whole study, next to
 * their catalogs: the PO, the last study semester for all exams, the track choice where it falls inside the study, thesis admission
 * and topic round, the Erasmus application, the Gesamtnote and Zusatzleistungen. Taken from the Besondere Teile, the general parts,
 * the Studienfachberatung's FAQ and the department's pages (as of 11.11.2026), each with its paragraph and page; what no source
 * says is null, never another programme's value. `cut` is null where the ordinance doesn't say whether the Gesamtnote is cut or
 * rounded (§ 35 cites § 19 Abs. 3 Satz 2, not Satz 3).
 */
import type { StudyRules } from "../types";
import { atMed } from "../lehramtSources";
import { KRPO, AT_MED, BT_MED, BT_NF_BWL, BT_NF_VWL } from "./wiwiSources";

export const WIWIBACHELORSB: readonly StudyRules[] = [
  {
    catalogId: "med-wirtschaftswissenschaft-po2018",
    po: { name: "PO 2018", from: null, until: null, sources: [AT_MED, BT_MED] },
    procedure: "med2018",
    allExamsBy: {
      studySemester: 8,
      sources: [atMed("§ 8a S. 1"), atMed("§ 8a S. 2")],
    },
    trackChoice: null,
    thesis: {
      admission: {
        wording:
          "Bei einer Arbeit in Wirtschaftswissenschaft: alle Module des Fachs bis einschließlich zum 3. Fachsemester und das Schulpraxissemester bestanden",
        ects: null,
        sources: [{ ...BT_MED, ref: "BT § 6", page: "S. 953" }, atMed("§ 15 Nr. 4"), atMed("§ 15 Nr. 5")],
      },
      allocation: null,
    },
    abroadApplication: null,
    // BT § 8 has one sentence and leaves the Fachnote's cut open; AT § 21 Abs. 2 S. 2 cuts only the Mastergesamtnote.
    grade: {
      wording: "Fachnote: Schnitt der benoteten Module des Fachs nach ECTS gewichtet, ohne die Masterarbeit",
      decimals: 1,
      cut: null,
      sources: [{ ...BT_MED, ref: "BT § 8 S. 1", page: "S. 953" }, atMed("§ 21 Abs. 2 S. 3")],
    },
    additional: {
      maxEcts: 21,
      wording: "über alle Bereiche zusammen",
      sources: [atMed("§ 1 Abs. 4 S. 4")],
    },
  },
  {
    catalogId: "nf-bwl-po2023",
    po: {
      name: "PO 2023",
      from: "WS 2023/24",
      until: null,
      sources: [{ ...BT_NF_BWL, ref: "§ 11 S. 2", page: "S. 338" }],
    },
    procedure: "krpo2021",
    allExamsBy: {
      studySemester: 9,
      wording: "mit einem Hauptfach von 7 oder 8 Semestern 1 oder 2 Semester später",
      sources: [
        { ...BT_NF_BWL, ref: "§ 9 S. 1", page: "PDF-S. 4" },
        { ...BT_NF_BWL, ref: "§ 9 S. 2", page: "PDF-S. 4" },
      ],
    },
    trackChoice: null,
    thesis: null,
    abroadApplication: null,
    grade: {
      wording: "Fachnote: Schnitt aller benoteten Module des Nebenfachs nach ECTS gewichtet",
      decimals: 2,
      cut: null,
      sources: [
        { ...BT_NF_BWL, ref: "§ 10", page: "PDF-S. 4" },
        { ...KRPO, ref: "§ 35 Abs. 3 S. 2", page: "S. 109" },
        { ...KRPO, ref: "§ 35 Abs. 2 S. 3", page: "S. 109" },
      ],
    },
    additional: {
      maxEcts: 15,
      sources: [
        { ...BT_NF_BWL, ref: "§ 2 Abs. 3", page: "PDF-S. 2" },
        { ...KRPO, ref: "§ 2 Abs. 5 S. 2", page: "S. 92" },
      ],
    },
  },
  {
    catalogId: "nf-vwl-po2023",
    po: {
      name: "PO 2023",
      from: "WS 2023/24",
      until: null,
      sources: [{ ...BT_NF_VWL, ref: "§ 11 S. 2", page: "S. 343" }],
    },
    procedure: "krpo2021",
    allExamsBy: {
      studySemester: 9,
      wording: "mit einem Hauptfach von 7 oder 8 Semestern 1 oder 2 Semester später",
      sources: [
        { ...BT_NF_VWL, ref: "§ 9 S. 1", page: "PDF-S. 4" },
        { ...BT_NF_VWL, ref: "§ 9 S. 2", page: "PDF-S. 4" },
      ],
    },
    trackChoice: null,
    thesis: null,
    abroadApplication: null,
    grade: {
      wording: "Fachnote: Schnitt aller benoteten Module des Nebenfachs nach ECTS gewichtet",
      decimals: 2,
      cut: null,
      sources: [
        { ...BT_NF_VWL, ref: "§ 10", page: "PDF-S. 4" },
        { ...KRPO, ref: "§ 35 Abs. 3 S. 2", page: "S. 109" },
        { ...KRPO, ref: "§ 35 Abs. 2 S. 3", page: "S. 109" },
      ],
    },
    additional: {
      maxEcts: 15,
      sources: [
        { ...BT_NF_VWL, ref: "§ 2 Abs. 3", page: "PDF-S. 2" },
        { ...KRPO, ref: "§ 2 Abs. 5 S. 2", page: "S. 92" },
      ],
    },
  },
];
