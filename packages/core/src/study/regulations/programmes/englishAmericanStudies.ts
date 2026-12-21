/**
 * The rules of English and American Studies as Hauptfach and Nebenfach of the B.A. Kombinationsstudiengang (KRPO 2021) over the
 * whole study, next to their part catalogs. The Bachelorgesamtnote comes from the frame (`catalog/frames/krpo2021.ts`); the grade
 * here is the part's Fachgesamtnote. Paragraphs as of 2022: the amendment of 2025 (AmtlBek 7/2025) inserted a new § 2 and moved
 * every later one up by one. Each rule with its page of the Amtliche Bekanntmachungen (read 13.12.2026); what no source says is
 * null.
 */
import type { StudyRules } from "../types";

const AMTLBEK =
  "https://uni-tuebingen.de/einrichtungen/verwaltung/i-universitaetsentwicklung-struktur-und-recht/abteilung-3-recht/amtliche-bekanntmachungen/";

const KRPO = { doc: "KRPO 2021", kind: "ordinance" as const, url: `${AMTLBEK}2021/` };
const BT_HF = {
  doc: "BT Hauptfach English and American Studies 2022",
  kind: "ordinance" as const,
  url: `${AMTLBEK}2022/`,
};
const BT_NF = {
  doc: "BT Nebenfach English and American Studies 2022",
  kind: "ordinance" as const,
  url: `${AMTLBEK}2022/`,
};

export const ENGLISH_AMERICAN_STUDIES_RULES: readonly StudyRules[] = [
  {
    catalogId: "hf-english-and-american-studies-po2022",
    po: { name: "PO 2022", from: "WS 2022/23", until: null, sources: [{ ...BT_HF, ref: "§ 15 S. 2", page: "S. 761" }] },
    procedure: "krpo2021-uni",
    allExamsBy: {
      studySemester: 12,
      sources: [
        { ...BT_HF, ref: "§ 13 S. 1", page: "S. 761" },
        { ...BT_HF, ref: "§ 13 S. 2", page: "S. 761" },
      ],
    },
    trackChoice: null,
    thesis: {
      admission: {
        wording: "Die CP der Module EAS_BA_01 bis 04 und 06 bis 10; die Arbeit wird auf Englisch geschrieben",
        ects: null,
        sources: [
          { ...BT_HF, ref: "§ 11", page: "S. 760" },
          { ...BT_HF, ref: "§ 10", page: "S. 760" },
        ],
      },
      allocation: null,
    },
    abroadApplication: null,
    grade: {
      wording:
        "Fachgesamtnote: 20 % Bachelorarbeit, 40 % EAS_BA_06 bis 09 und 40 % EAS_BA_10 bis 12, jeweils nach ECTS gewichtet; die Basismodule und die überfachlichen Kompetenzen zählen nicht",
      decimals: 2,
      cut: null,
      sources: [
        { ...BT_HF, ref: "§ 14", page: "S. 761" },
        { ...KRPO, ref: "§ 35 Abs. 2 S. 1", page: "S. 109" },
        { ...KRPO, ref: "§ 35 Abs. 3", page: "S. 109" },
      ],
    },
    additional: {
      maxEcts: 30,
      sources: [
        { ...BT_HF, ref: "§ 2 Abs. 3", page: "S. 758" },
        { ...KRPO, ref: "§ 2 Abs. 5", page: "S. 92" },
      ],
    },
  },
  {
    catalogId: "nf-english-and-american-studies-po2022",
    po: { name: "PO 2022", from: "WS 2022/23", until: null, sources: [{ ...BT_NF, ref: "§ 11 S. 2", page: "S. 766" }] },
    procedure: "krpo2021-uni",
    allExamsBy: {
      studySemester: 12,
      wording: "mit einem Hauptfach von 7 oder 8 Semestern 1 oder 2 Semester später",
      sources: [
        { ...BT_NF, ref: "§ 9 S. 1", page: "S. 765" },
        { ...BT_NF, ref: "§ 9 S. 2", page: "S. 765" },
      ],
    },
    trackChoice: null,
    thesis: null,
    abroadApplication: null,
    grade: {
      wording: "Fachgesamtnote: Schnitt von EAS_BA_06 bis 09 nach ECTS gewichtet",
      decimals: 2,
      cut: null,
      sources: [
        { ...BT_NF, ref: "§ 10", page: "S. 766" },
        { ...KRPO, ref: "§ 35 Abs. 2 S. 1", page: "S. 109" },
        { ...KRPO, ref: "§ 35 Abs. 3", page: "S. 109" },
      ],
    },
    additional: {
      maxEcts: 30,
      sources: [
        { ...BT_NF, ref: "§ 2 Abs. 3", page: "S. 764" },
        { ...KRPO, ref: "§ 2 Abs. 5", page: "S. 92" },
      ],
    },
  },
];
