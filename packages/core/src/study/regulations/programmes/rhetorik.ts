/**
 * The rules of B.A. Allgemeine Rhetorik as Hauptfach and Nebenfach over the whole study: PO 2026 (AmtlBek 2026 Nr. 2) and PO 2023
 * (AmtlBek 2022 Nr. 25 and 26) under the KRPO 2021, PO 2023 keeping its students until 31.03.2032, and PO 2019 (AmtlBek 2019 Nr. 6)
 * under Rhetorik's own AT of 2012 until 30.09.2028 (read 13.12.2026), each with its paragraph and page. A part's `grade` is its
 * Fachnote; the frame makes the Gesamtnote. The four KRPO Besondere Teile move the KRPO's retake deadlines forward
 * (`krpo2021-rhetorik`); none of the six allows Zusatzleistungen beyond its general part's or sets a last study semester.
 */
import type { StudyRules } from "../types";

const AMTLBEK =
  "https://uni-tuebingen.de/einrichtungen/verwaltung/i-universitaetsentwicklung-struktur-und-recht/abteilung-3-recht/amtliche-bekanntmachungen/";
const BT_HF_2026 = { doc: "BT Hauptfach Allgemeine Rhetorik 2026", kind: "ordinance" as const, url: `${AMTLBEK}2026/` };
const BT_NF_2026 = { doc: "BT Nebenfach Allgemeine Rhetorik 2026", kind: "ordinance" as const, url: `${AMTLBEK}2026/` };
const BT_HF_2023 = { doc: "BT Hauptfach Allgemeine Rhetorik 2023", kind: "ordinance" as const, url: `${AMTLBEK}2022/` };
const BT_NF_2023 = { doc: "BT Nebenfach Allgemeine Rhetorik 2023", kind: "ordinance" as const, url: `${AMTLBEK}2022/` };
const KRPO = { doc: "KRPO 2021", kind: "ordinance" as const, url: `${AMTLBEK}2021/` };
const BT_2019 = { doc: "BT B.A. Allgemeine Rhetorik 2019", kind: "ordinance" as const, url: `${AMTLBEK}2019/` };
const AT_2012 = { doc: "AT B.A. Allgemeine Rhetorik 2012", kind: "ordinance" as const, url: `${AMTLBEK}2012/` };
/** The PO 2023 BTs keep PO 2019's students until "31.09.2028", read as 30.09.2028 (the catalogs' gap `transitionDate`). */
const UNTIL_2028 = "2028-09-30";

/** KRPO § 35 (3) S. 2: the Fachgesamtnote as § 19 (2) and (3) S. 2 form a module grade; the cut after two decimals is the
 * catalogs' reading (gap `gradeTruncation`), so `cut` is null. */
const KRPO_FACHNOTE = { ...KRPO, ref: "§ 35 Abs. 3 S. 2", page: "S. 109" };

export const RHETORIK_RULES: readonly StudyRules[] = [
  {
    catalogId: "hf-allgemeine-rhetorik-po2026",
    po: {
      name: "PO 2026",
      from: "WS 2026/27",
      until: null,
      sources: [{ ...BT_HF_2026, ref: "§ 13 S. 2", page: "S. 14" }],
    },
    procedure: "krpo2021-rhetorik",
    allExamsBy: null,
    trackChoice: null,
    thesis: {
      admission: {
        wording: "Die CP von RHT_BA-01 bis RHT_BA-05, neben den Voraussetzungen der KRPO",
        ects: null,
        sources: [
          { ...BT_HF_2026, ref: "§ 10", page: "S. 13" },
          { ...KRPO, ref: "§ 29", page: "S. 107" },
        ],
      },
      allocation: null,
    },
    abroadApplication: null,
    grade: {
      wording:
        "Fachgesamtnote: 30 % Bachelorarbeit, 15 % mündliche Abschlussprüfung, je 10 % RHT_BA-02 und RHT_BA-05, 35 % Schnitt von RHT_BA-01, -04, -06 und -07 nach CP",
      decimals: 2,
      cut: null,
      sources: [{ ...BT_HF_2026, ref: "§ 12", page: "S. 14" }, KRPO_FACHNOTE],
    },
    additional: null,
  },
  {
    catalogId: "nf-allgemeine-rhetorik-po2026",
    po: {
      name: "PO 2026",
      from: "WS 2026/27",
      until: null,
      sources: [{ ...BT_NF_2026, ref: "§ 10 S. 2", page: "S. 18" }],
    },
    procedure: "krpo2021-rhetorik",
    allExamsBy: null,
    trackChoice: null,
    thesis: null,
    abroadApplication: null,
    grade: {
      wording: "Fachgesamtnote: Schnitt der Module RHT_BA-11 bis RHT_BA-16 nach CP gewichtet",
      decimals: 2,
      cut: null,
      sources: [{ ...BT_NF_2026, ref: "§ 9", page: "S. 18" }, KRPO_FACHNOTE],
    },
    additional: null,
  },
  {
    catalogId: "hf-allgemeine-rhetorik-po2023",
    po: {
      name: "PO 2023",
      from: "SS 2023",
      until: "2032-03-31",
      sources: [
        { ...BT_HF_2023, ref: "§ 16 S. 2", page: "S. 636" },
        { ...BT_HF_2026, ref: "§ 13 S. 3", page: "S. 14" },
      ],
      changeBy: {
        date: "2027-03-31",
        to: "PO 2026",
        sources: [{ ...BT_HF_2026, ref: "§ 13 S. 3-7", page: "S. 14" }],
      },
    },
    procedure: "krpo2021-rhetorik",
    allExamsBy: null,
    trackChoice: null,
    thesis: {
      admission: {
        wording:
          "Die CP aller Module, die die Modultabelle bis zum 5. Fachsemester vorsieht, und das bestandene Rhetorikum",
        ects: null,
        sources: [
          { ...BT_HF_2023, ref: "§ 13", page: "S. 635" },
          { ...KRPO, ref: "§ 29", page: "S. 107" },
        ],
      },
      allocation: null,
    },
    abroadApplication: null,
    grade: {
      wording:
        "Fachgesamtnote: 30 % Bachelorarbeit, 15 % mündliche Abschlussprüfung, 20 % RHT_BA-9, 5 % RHT_BA-8, je 15 % Rhetorikum und Orientierungsprüfung",
      decimals: 2,
      cut: null,
      sources: [{ ...BT_HF_2023, ref: "§ 15", page: "S. 636" }, KRPO_FACHNOTE],
    },
    additional: null,
  },
  {
    catalogId: "nf-allgemeine-rhetorik-po2023",
    po: {
      name: "PO 2023",
      from: "SS 2023",
      until: "2032-03-31",
      sources: [
        { ...BT_NF_2023, ref: "§ 12 S. 2", page: "S. 698" },
        { ...BT_NF_2026, ref: "§ 10 S. 3", page: "S. 18" },
      ],
      changeBy: {
        date: "2027-03-31",
        to: "PO 2026",
        sources: [{ ...BT_NF_2026, ref: "§ 10 S. 3-7", page: "S. 18" }],
      },
    },
    procedure: "krpo2021-rhetorik",
    allExamsBy: null,
    trackChoice: null,
    thesis: null,
    abroadApplication: null,
    grade: {
      wording: "Fachgesamtnote: 50 % RHT_BA-17, 10 % RHT_BA-16, je 20 % Rhetorikum und Orientierungsprüfung",
      decimals: 2,
      cut: null,
      sources: [{ ...BT_NF_2023, ref: "§ 11", page: "S. 698" }, KRPO_FACHNOTE],
    },
    additional: null,
  },
  {
    catalogId: "hf-allgemeine-rhetorik-po2019",
    po: {
      name: "PO 2019",
      from: "WS 2019/20",
      until: UNTIL_2028,
      sources: [
        { ...BT_2019, ref: "§ 13 S. 2", page: "S. 177" },
        { ...BT_HF_2023, ref: "§ 16 S. 3", page: "S. 636" },
      ],
      changeBy: {
        date: "2027-03-31",
        to: "PO 2026",
        via: { name: "PO 2023", until: "2032-03-31" },
        sources: [
          { ...BT_HF_2026, ref: "§ 13 S. 3-7", page: "S. 14" },
          { ...BT_HF_2023, ref: "§ 16 S. 3-7", page: "S. 636" },
        ],
      },
    },
    procedure: "rhetorik-ba2012",
    allExamsBy: null,
    trackChoice: null,
    thesis: {
      admission: {
        wording:
          "Die Lehrveranstaltungen des dritten Studienjahres, das bestandene Rhetorikum und die Orientierungsprüfung",
        ects: null,
        sources: [
          { ...BT_2019, ref: "§ 10 Abs. 1", page: "S. 177" },
          { ...AT_2012, ref: "§ 23", page: "S. 1371" },
        ],
      },
      allocation: null,
    },
    abroadApplication: null,
    grade: {
      wording:
        "Fachnote: 30 % Bachelorarbeit, 15 % mündliche Bachelorprüfung, 20 % RHT_BA-9, 5 % RHT_BA-8, je 15 % Rhetorikum und Orientierungsprüfung",
      decimals: 2,
      cut: null,
      sources: [
        { ...BT_2019, ref: "§ 12 Abs. 1", page: "S. 177" },
        { ...AT_2012, ref: "§ 29 Abs. 2", page: "S. 1375" },
      ],
    },
    additional: null,
  },
  {
    catalogId: "nf-allgemeine-rhetorik-po2019",
    po: {
      name: "PO 2019",
      from: "WS 2019/20",
      until: UNTIL_2028,
      sources: [
        { ...BT_2019, ref: "§ 13 S. 2", page: "S. 177" },
        { ...BT_NF_2023, ref: "§ 12 S. 3", page: "S. 698" },
      ],
      changeBy: {
        date: "2027-03-31",
        to: "PO 2026",
        via: { name: "PO 2023", until: "2032-03-31" },
        sources: [
          { ...BT_NF_2026, ref: "§ 10 S. 3-7", page: "S. 18" },
          { ...BT_NF_2023, ref: "§ 12 S. 3-7", page: "S. 698" },
        ],
      },
    },
    procedure: "rhetorik-ba2012",
    allExamsBy: null,
    trackChoice: null,
    thesis: null,
    abroadApplication: null,
    grade: {
      wording: "Fachnote: 50 % RHT_BA-17, 10 % RHT_BA-16, je 20 % Rhetorikum und Orientierungsprüfung",
      decimals: 2,
      cut: null,
      sources: [
        { ...BT_2019, ref: "§ 12 Abs. 2", page: "S. 177" },
        { ...AT_2012, ref: "§ 29 Abs. 2", page: "S. 1375" },
      ],
    },
    additional: null,
  },
];
