/**
 * The rules of the Geographisches Institut's M.Sc. Physische Geographie and M.A. Humangeographie – Global Studies over the whole
 * study, next to their catalogs, and of the Nebenfach Geographie (KRPO 2021). Taken from the Besondere Teile (AmtlBek 2021 Nr. 5),
 * the Rahmenordnungen 2021 and the handbooks, each with its paragraph and page; what no source says is null. The Besondere Teile
 * set no thesis admission, so it is the handbooks' prerequisite for GEO 98 and GEO 99. `cut` is null as for every Rahmenordnung
 * programme (§ 35 cites § 19 Abs. 3 Satz 2, not Satz 3).
 */
import type { StudyRules } from "../types";

const SATZUNGEN =
  "https://uni-tuebingen.de/fakultaeten/mathematisch-naturwissenschaftliche-fakultaet/studium/satzungen/";
const STUDIUM =
  "https://uni-tuebingen.de/fakultaeten/mathematisch-naturwissenschaftliche-fakultaet/fachbereiche/geowissenschaften/studium/";
const AMTLBEK_2021 =
  "https://uni-tuebingen.de/einrichtungen/verwaltung/i-universitaetsentwicklung-struktur-und-recht/abteilung-3-recht/amtliche-bekanntmachungen/2021/";
const MRPO = { doc: "MRPO 2021", kind: "ordinance" as const, url: AMTLBEK_2021 };
const KRPO = { doc: "KRPO 2021", kind: "ordinance" as const, url: AMTLBEK_2021 };
const BT_NF = {
  doc: "BT Nebenfach Geographie 2021",
  kind: "ordinance" as const,
  url: `${SATZUNGEN}geographie-bsc-nebenfach/`,
};
const BT_HUMAN = {
  doc: "BT M.A. Humangeographie – Global Studies 2021",
  kind: "ordinance" as const,
  url: `${SATZUNGEN}humangeographie-global-studies-ma/`,
};
const BT_PHYSISCH = {
  doc: "BT M.Sc. Physische Geographie 2021",
  kind: "ordinance" as const,
  url: `${SATZUNGEN}physische-geographie-msc/`,
};
const MHB_HUMAN = {
  doc: "Modulhandbuch M.A. Humangeographie – Global Studies",
  kind: "handbook" as const,
  url: `${STUDIUM}studiengaenge/geographie/master-humangeographie/downloadbereich/`,
};
const MHB_PHYSISCH = {
  doc: "Modulhandbuch M.Sc. Physische Geographie",
  kind: "handbook" as const,
  url: `${STUDIUM}studiengaenge/geographie/master-physische-geographie/downloadbereich/`,
};

/** The two Masters' Besondere Teile share their wording from § 9 on. */
function master(
  catalogId: string,
  bt: typeof BT_HUMAN,
  pages: { additional: string; end: string },
  rest: Pick<StudyRules, "trackChoice" | "thesis">,
): StudyRules {
  return {
    catalogId,
    po: { name: "PO 2021", from: "WS 2021/22", until: null, sources: [{ ...bt, ref: "§ 12 S. 2", page: pages.end }] },
    procedure: "mrpo2021-uni",
    allExamsBy: {
      studySemester: 8,
      wording:
        "ausgenommen, wer eine Promotion in der Geographie anstrebt und dafür eine Betreuungszusage des Fachbereichs hat",
      sources: [
        { ...bt, ref: "§ 10 S. 1", page: pages.end },
        { ...bt, ref: "§ 10 S. 2", page: pages.end },
        { ...bt, ref: "§ 10 S. 3", page: pages.end },
      ],
    },
    ...rest,
    // The institute sets the date each year, so the month is the rule and the day only an example.
    abroadApplication: {
      studySemester: 1,
      months: [1],
      wording:
        "Erasmus: Unterlagen beim Erasmus-Koordinator des Geographischen Instituts einreichen (2027: bis 31. Januar)",
      sources: [
        {
          doc: "Erasmus+ Geographie",
          kind: "website",
          url: `${STUDIUM}international-1/erasmus-geographie/`,
          ref: "Bewerbungsunterlagen",
        },
      ],
    },
    grade: {
      wording: "Schnitt aller benoteten Module nach CP gewichtet",
      decimals: 2,
      cut: null,
      sources: [
        { ...bt, ref: "§ 11", page: pages.end },
        { ...MRPO, ref: "§ 35 Abs. 2 S. 2", page: "S. 131" },
      ],
    },
    additional: {
      maxEcts: 30,
      wording: "nur Module des Studiengangs",
      sources: [
        { ...bt, ref: "§ 3 Abs. 3", page: pages.additional },
        { ...MRPO, ref: "§ 2 Abs. 5 S. 2", page: "S. 115" },
      ],
    },
  };
}

export const GEOGRAPHIE_MASTER_RULES: readonly StudyRules[] = [
  master(
    "msc-physische-geographie-po2021",
    BT_PHYSISCH,
    { additional: "S. 167", end: "S. 169" },
    {
      trackChoice: null,
      thesis: {
        admission: {
          wording: "Leistungspunkte des 1. und 2. Fachsemesters",
          ects: null,
          sources: [{ ...MHB_PHYSISCH, ref: "GEO 98, Teilnahmevoraussetzungen", page: "S. 13" }],
        },
        allocation: null,
      },
    },
  ),
  master(
    "ma-humangeographie-global-studies-po2021",
    BT_HUMAN,
    { additional: "S. 162", end: "S. 164" },
    {
      trackChoice: {
        studySemester: 3,
        wording:
          "Bis zum Beginn des 3. Fachsemesters; wer „by research“ wählt, bereitet das Projekt im Ausland schon im 2. vor",
        sources: [
          { ...MHB_HUMAN, ref: "Studienaufbau", page: "S. 4" },
          { ...BT_HUMAN, ref: "§ 5 Abs. 1 S. 3", page: "S. 163" },
        ],
      },
      thesis: {
        admission: {
          wording: "Leistungspunkte des 1. und 2. Fachsemesters",
          ects: null,
          sources: [{ ...MHB_HUMAN, ref: "GEO 99, Teilnahmevoraussetzungen", page: "S. 17" }],
        },
        allocation: null,
      },
    },
  ),
  {
    catalogId: "nf-geographie-po2021",
    po: { name: "PO 2021", from: "WS 2021/22", until: null, sources: [{ ...BT_NF, ref: "§ 8 S. 2", page: "S. 148" }] },
    procedure: "krpo2021-uni",
    allExamsBy: null,
    trackChoice: null,
    thesis: null,
    abroadApplication: null,
    grade: {
      wording: "Fachnote: Schnitt aller benoteten Module des Nebenfachs nach CP gewichtet",
      decimals: 2,
      cut: null,
      sources: [
        { ...BT_NF, ref: "§ 7", page: "S. 148" },
        { ...KRPO, ref: "§ 35 Abs. 3 S. 2", page: "S. 109" },
      ],
    },
    additional: {
      maxEcts: 0,
      wording: "Zusätzliche CP nur, wo der Besondere Teil sie zulässt; dieser sieht keine vor",
      sources: [{ ...KRPO, ref: "§ 2 Abs. 5 S. 1", page: "S. 92" }],
    },
  },
];
