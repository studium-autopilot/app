/**
 * The rules of the Deutsches Seminar's parts of degrees over the whole study: B.A. Germanistik as Hauptfach and Nebenfach (KRPO
 * 2021) and Deutsch as a Lehramt subject in the B.Ed. (AT 2015) and the M.Ed. (AT 2018), all four Besondere Teile of AmtlBek
 * 2022 Nr. 4 (read 13.12.2026), each with its paragraph and page. A part's `grade` is its Fachnote; the frame makes the
 * Gesamtnote. None of the four sets Zusatzleistungen as a number except the B.Ed.'s Vorleistungen for the M.Ed.
 */
import type { StudyRules } from "../types";

const AMTLBEK = "https://uni-tuebingen.de/einrichtungen/verwaltung/i-universitaetsentwicklung-struktur-und-recht/abteilung-3-recht/amtliche-bekanntmachungen/";
const BT_GER_HF = { doc: "BT Hauptfach Germanistik 2022", kind: "ordinance" as const, url: `${AMTLBEK}2022/` };
const BT_GER_NF = { doc: "BT Nebenfach Germanistik 2022", kind: "ordinance" as const, url: `${AMTLBEK}2022/` };
const BT_DEU_BED = { doc: "BT B.Ed. Deutsch 2022", kind: "ordinance" as const, url: `${AMTLBEK}2022/` };
const BT_DEU_MED = { doc: "BT M.Ed. Deutsch 2022", kind: "ordinance" as const, url: `${AMTLBEK}2022/` };
const KRPO = { doc: "KRPO 2021", kind: "ordinance" as const, url: `${AMTLBEK}2021/` };
const AT_BED = { doc: "AT B.Ed. 2015", kind: "ordinance" as const, url: `${AMTLBEK}2015/` };
/** Its third amendment, which added the Vorleistungen for the M.Ed. (§ 3c). */
const AT_BED_2020 = { doc: "AT B.Ed. 2015, Änderung 2020", kind: "ordinance" as const, url: `${AMTLBEK}2020/` };
const AT_MED = { doc: "AT M.Ed. 2018", kind: "ordinance" as const, url: `${AMTLBEK}2018/` };

/** KRPO § 35 (3) S. 2: the Fachgesamtnote as § 19 (2) and (3) S. 2 form a module grade; the cut after two decimals is the
 * catalogs' reading (gap `fachnoteDecimals`). */
const KRPO_FACHNOTE = { ...KRPO, ref: "§ 35 Abs. 3 S. 2", page: "S. 109" };

export const DEUTSCH_RULES: readonly StudyRules[] = [
  {
    catalogId: "hf-germanistik-po2022",
    po: { name: "PO 2022", from: "WS 2022/23", until: null, sources: [{ ...BT_GER_HF, ref: "§ 12 S. 2", page: "S. 117" }] },
    procedure: "krpo2021-uni",
    allExamsBy: null,
    trackChoice: null,
    thesis: {
      admission: {
        wording: "Die Zulassungsvoraussetzungen der KRPO; der Besondere Teil nennt keine weiteren",
        ects: null,
        sources: [{ ...KRPO, ref: "§ 29", page: "S. 107" }, { ...BT_GER_HF, ref: "§ 9", page: "S. 116" }],
      },
      allocation: null,
    },
    abroadApplication: null,
    grade: {
      wording: "Fachgesamtnote: 20 % Bachelorarbeit, 80 % Schnitt der übrigen benoteten Module nach CP gewichtet, ohne die Grundlagenmodule GER-BA-01 bis -03",
      decimals: 2,
      cut: true,
      sources: [{ ...BT_GER_HF, ref: "§ 11", page: "S. 117" }, KRPO_FACHNOTE],
    },
    additional: {
      maxEcts: null,
      wording: "zusätzliche CP aus den Modulen des Hauptfachs, nicht in den Noten",
      sources: [{ ...BT_GER_HF, ref: "§ 2 Abs. 3", page: "S. 114" }, { ...KRPO, ref: "§ 2 Abs. 5", page: "S. 92" }],
    },
  },
  {
    catalogId: "nf-germanistik-po2022",
    po: { name: "PO 2022", from: "WS 2022/23", until: null, sources: [{ ...BT_GER_NF, ref: "§ 9 S. 2", page: "S. 121" }] },
    procedure: "krpo2021-uni",
    allExamsBy: null,
    trackChoice: null,
    thesis: null,
    abroadApplication: null,
    grade: {
      wording: "Fachgesamtnote: Schnitt der benoteten Module nach CP gewichtet, ohne die Grundlagenmodule GER-BA-01 bis -03",
      decimals: 2,
      cut: true,
      sources: [{ ...BT_GER_NF, ref: "§ 8", page: "S. 121" }, KRPO_FACHNOTE],
    },
    additional: {
      maxEcts: null,
      wording: "zusätzliche CP aus den Modulen des Nebenfachs, nicht in den Noten",
      sources: [{ ...BT_GER_NF, ref: "§ 2 Abs. 3", page: "S. 119" }, { ...KRPO, ref: "§ 2 Abs. 5", page: "S. 92" }],
    },
  },
  {
    catalogId: "bed-deutsch-po2022",
    po: { name: "PO 2022", from: "WS 2022/23", until: null, sources: [{ ...BT_DEU_BED, ref: "§ 9 S. 2", page: "S. 91" }] },
    procedure: "bed2015",
    allExamsBy: { studySemester: 12, sources: [{ ...AT_BED, ref: "§ 8a S. 1", page: "S. 478" }, { ...AT_BED, ref: "§ 8a S. 2", page: "S. 478" }] },
    trackChoice: null,
    thesis: {
      admission: {
        wording: "Bei einer Arbeit in Deutsch: die CP von DEU-BE-1 bis DEU-BE-6",
        ects: null,
        sources: [{ ...BT_DEU_BED, ref: "§ 6", page: "S. 91" }, { ...AT_BED, ref: "§ 15 Nr. 3", page: "S. 483" }],
      },
      allocation: null,
    },
    abroadApplication: null,
    grade: {
      wording: "Fachnote: Schnitt der benoteten Module nach CP gewichtet, ohne DEU-BE-1 bis -3, DEU-BE-8 und DEU-BE-9 doppelt; die Bachelorarbeit zählt in der Gesamtnote",
      decimals: 1,
      cut: true,
      sources: [{ ...BT_DEU_BED, ref: "§ 8", page: "S. 91" }, { ...AT_BED, ref: "§ 14 Abs. 3 S. 2", page: "S. 482" }],
    },
    additional: {
      maxEcts: 22,
      wording: "nur DEU-ME-1 und DEU-ME-2 des M.Ed. vorab",
      sources: [{ ...BT_DEU_BED, ref: "§ 3 Abs. 3", page: "S. 90" }, { ...AT_BED_2020, ref: "Art. 1 Nr. 1 (§ 3c)", page: "S. 320" }],
    },
  },
  {
    catalogId: "med-deutsch-po2022",
    po: { name: "PO 2022", from: "WS 2022/23", until: null, sources: [{ ...BT_DEU_MED, ref: "§ 9 S. 2", page: "S. 96" }] },
    procedure: "med2018",
    allExamsBy: { studySemester: 8, sources: [{ ...AT_MED, ref: "§ 8a S. 1", page: "S. 807" }, { ...AT_MED, ref: "§ 8a S. 2", page: "S. 807" }] },
    trackChoice: null,
    thesis: {
      admission: {
        wording: "Bei einer Arbeit in Deutsch: die CP von DEU-ME-1 (Literatur), DEU-ME-2 (Sprache) oder DEU-ME-3 (Fachdidaktik), je nach Bereich der Arbeit",
        ects: null,
        sources: [{ ...BT_DEU_MED, ref: "§ 6", page: "S. 96" }, { ...AT_MED, ref: "§ 15 S. 1 Nr. 5", page: "S. 812" }],
      },
      allocation: null,
    },
    abroadApplication: null,
    grade: {
      wording: "Fachnote: Schnitt der benoteten Module nach CP gewichtet, ohne die Masterarbeit",
      decimals: 1,
      cut: true,
      sources: [
        { ...BT_DEU_MED, ref: "§ 8", page: "S. 96" },
        { ...AT_MED, ref: "§ 14 Abs. 3 S. 2", page: "S. 811" },
        { ...AT_MED, ref: "§ 21 Abs. 2 S. 1", page: "S. 817" },
        { ...AT_MED, ref: "§ 21 Abs. 2 S. 2", page: "S. 817" },
      ],
    },
    additional: { maxEcts: 21, wording: "über beide Fächer und die Bildungswissenschaften zusammen", sources: [{ ...AT_MED, ref: "§ 1 Abs. 4 S. 4", page: "S. 797" }] },
  },
];
