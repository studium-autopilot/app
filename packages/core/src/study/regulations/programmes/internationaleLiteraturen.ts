/**
 * The rules of B.A. Internationale Literaturen as Hauptfach and Nebenfach (KRPO 2021) over the whole study, from their Besondere
 * Teile of AmtlBek 2022 Nr. 4 (read 13.12.2026), each with its paragraph and page. A part's `grade` is its Fachnote; the frame
 * makes the Gesamtnote. Neither sets a Frist for its first modules or a last study semester for all exams.
 */
import type { StudyRules } from "../types";

const AMTLBEK =
  "https://uni-tuebingen.de/einrichtungen/verwaltung/i-universitaetsentwicklung-struktur-und-recht/abteilung-3-recht/amtliche-bekanntmachungen/";
const BT_HF = {
  doc: "BT Hauptfach Internationale Literaturen 2022",
  kind: "ordinance" as const,
  url: `${AMTLBEK}2022/`,
};
const BT_NF = {
  doc: "BT Nebenfach Internationale Literaturen 2022",
  kind: "ordinance" as const,
  url: `${AMTLBEK}2022/`,
};
const KRPO = { doc: "KRPO 2021", kind: "ordinance" as const, url: `${AMTLBEK}2021/` };

/** KRPO § 35 (3) S. 2: the Fachgesamtnote as § 19 (2) and (3) S. 2 form a module grade; the cut after two decimals is the
 * catalogs' reading (gap `gradeTruncation`), so `cut` is null. */
const KRPO_FACHNOTE = { ...KRPO, ref: "§ 35 Abs. 3 S. 2", page: "S. 109" };

export const INTERNATIONALE_LITERATUREN_RULES: readonly StudyRules[] = [
  {
    catalogId: "hf-internationale-literaturen-po2022",
    po: { name: "PO 2022", from: "WS 2022/23", until: null, sources: [{ ...BT_HF, ref: "§ 10 S. 2", page: "S. 125" }] },
    procedure: "krpo2021-uni",
    allExamsBy: null,
    trackChoice: null,
    thesis: {
      admission: {
        wording:
          "Die Zulassungsvoraussetzungen der KRPO; das Modulhandbuch setzt IL_BA_03, IL_BA_05 und IL_BA_06 voraus",
        ects: null,
        sources: [
          { ...KRPO, ref: "§ 29", page: "S. 107" },
          { ...BT_HF, ref: "§ 8", page: "S. 124" },
          {
            doc: "Modulhandbuch B.A. Internationale Literaturen Hauptfach 2022",
            ref: "IL_BA_10",
            page: "S. 17",
            kind: "handbook",
          },
        ],
      },
      allocation: null,
    },
    abroadApplication: null,
    grade: {
      wording: "Fachgesamtnote: 20 % Bachelorarbeit, 80 % Schnitt der übrigen benoteten Module nach CP gewichtet",
      decimals: 2,
      cut: null,
      sources: [{ ...BT_HF, ref: "§ 9", page: "S. 124" }, KRPO_FACHNOTE],
    },
    additional: {
      maxEcts: null,
      wording: "zusätzliche CP aus den Modulen des Hauptfachs, nicht in den Noten",
      sources: [
        { ...BT_HF, ref: "§ 2 Abs. 3", page: "S. 123" },
        { ...KRPO, ref: "§ 2 Abs. 5", page: "S. 92" },
      ],
    },
  },
  {
    catalogId: "nf-internationale-literaturen-po2022",
    po: { name: "PO 2022", from: "WS 2022/23", until: null, sources: [{ ...BT_NF, ref: "§ 7 S. 2", page: "S. 128" }] },
    procedure: "krpo2021-uni",
    allExamsBy: null,
    trackChoice: null,
    thesis: null,
    abroadApplication: null,
    grade: {
      wording: "Fachgesamtnote: Schnitt aller benoteten Module nach CP gewichtet",
      decimals: 2,
      cut: null,
      sources: [{ ...BT_NF, ref: "§ 6", page: "S. 127" }, KRPO_FACHNOTE],
    },
    additional: {
      maxEcts: null,
      wording: "zusätzliche CP aus den Modulen des Nebenfachs, nicht in den Noten",
      sources: [
        { ...BT_NF, ref: "§ 2 Abs. 3", page: "S. 127" },
        { ...KRPO, ref: "§ 2 Abs. 5", page: "S. 92" },
      ],
    },
  },
];
