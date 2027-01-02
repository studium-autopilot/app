/**
 * The Fachbereich Psychologie's programmes (Mathematisch-Naturwissenschaftliche Fakultät): the B.Sc. Psychologie and the
 * polyvalent B.Sc. (the Approbation route's first half), each under the PO 2021 and its 2026 amendment, the M.Sc. Psychologie
 * under the PO 2021 and its 2024 amendment, and the M.Sc. Klinische Psychologie und Psychotherapie. Exams follow the
 * university-wide BRPO/MRPO 2021 with the department's certificate deadline (`-psychologie`): its Klausuren page asks for the
 * certificate "bis zum 3. Tag nach der verpassten Prüfung".
 */
import type { RuleSource, StudyRules } from "../types";

const PSY =
  "https://uni-tuebingen.de/fakultaeten/mathematisch-naturwissenschaftliche-fakultaet/fachbereiche/psychologie/studium/im-studium/";
/** The department's page with every ordinance, handbook and plan of its programmes. */
const ORDINANCES = `${PSY}modulhandbuecher-pruefungsordnungen-und-studienplaene/`;
const THESES = `${PSY}bachelorarbeitenmasterarbeiten/`;
const OUTGOINGS = `${PSY}auslandssemester/infos-fuer-outgoings/`;
const AMTLBEK_2026 =
  "https://uni-tuebingen.de/einrichtungen/verwaltung/i-universitaetsentwicklung-struktur-und-recht/abteilung-3-recht/amtliche-bekanntmachungen/2026/";
const AMTLBEK_2024 =
  "https://uni-tuebingen.de/einrichtungen/verwaltung/i-universitaetsentwicklung-struktur-und-recht/abteilung-3-recht/amtliche-bekanntmachungen/2024/";

const ordinance = (doc: string, url = ORDINANCES) => ({ doc, kind: "ordinance" as const, url });
const BT_BSC = ordinance("BT B.Sc. Psychologie 2021");
const BT_BSC_2026 = ordinance("1. Änderung BT B.Sc. Psychologie 2026", AMTLBEK_2026);
const BT_POLY = ordinance("BT B.Sc. Psychologie polyvalent 2021");
const BT_POLY_2026 = ordinance("1. Änderung BT B.Sc. Psychologie polyvalent 2026", AMTLBEK_2026);
const BT_MSC = ordinance("BT M.Sc. Psychologie 2021");
const BT_MSC_2024 = ordinance("1. Änderung BT M.Sc. Psychologie 2024", AMTLBEK_2024);
const BT_KLIPP = ordinance("BT M.Sc. Klinische Psychologie und Psychotherapie 2023");
const BRPO = ordinance("BRPO 2021");
/** Each Besonderer Teil's deadline keeps the Prüfungsanspruch where the student isn't at fault (its S. 2). */
const NO_FAULT = "später, wer die Fristüberschreitung nicht zu vertreten hat";
const MRPO = ordinance("MRPO 2021");
const THESES_PAGE = {
  doc: "Website des Fachbereichs",
  ref: "Bachelorarbeiten/Masterarbeiten",
  kind: "website" as const,
  url: THESES,
};
const OUTGOINGS_PAGE = {
  doc: "Website des Fachbereichs",
  ref: "Infos für Outgoings",
  kind: "website" as const,
  url: OUTGOINGS,
};

// The department dates each round anew (only the round for SoSe 2027 is published), so the rule holds the month, not a day: a
// later year's day would read as a published deadline.
const bachelorAllocation = {
  studySemester: 5,
  months: [11],
  wording:
    "Themenvergabe in Alma im Wintersemester vor der Arbeit: Prioritäten für die Themen der Arbeitsbereiche angeben (für das SoSe 2027: 2.–12.11.2026); wer schon eine Betreuungszusage hat, nimmt nicht teil",
  sources: [THESES_PAGE],
};

const erasmus = (studySemester: number, suits: string) => ({
  studySemester,
  months: [2],
  day: 15,
  wording: `ERASMUS+: Bewerbung beim Fachbereich bis 15. Februar für das folgende Winter- und Sommersemester; ${suits}`,
  sources: [OUTGOINGS_PAGE],
});

const bachelorGrade = (sources: readonly RuleSource[]) => ({
  wording: "Schnitt aller benoteten Module nach Leistungspunkten gewichtet",
  decimals: 2,
  cut: null,
  sources: [...sources, { ...BRPO, ref: "§ 35 Abs. 2", page: "S. 86" }],
});

/** Both Bachelors' PO 2021: where it began (`own`) and the amendment that made the PO 2026 (`next`), whose Art. 2 ends it. */
const bachelorPo2021 = (own: RuleSource, next: Omit<RuleSource, "ref">): StudyRules["po"] => ({
  name: "PO 2021",
  from: "WS 2021/22",
  until: "2031-03-31",
  sources: [own, { ...next, ref: "Art. 2 S. 3" }],
  changeBy: { date: "2027-03-31", to: "PO 2026", sources: [{ ...next, ref: "Art. 2 S. 3-7" }] },
});

/** No Besonderer Teil here allows credits beyond the degree, which the Rahmenordnung leaves to it (§ 2 Abs. 5 S. 1). */
const NO_ADDITIONAL_BSC = { maxEcts: 0, sources: [{ ...BRPO, ref: "§ 2 Abs. 5 S. 1", page: "S. 70" }] };
const NO_ADDITIONAL_MSC = { maxEcts: 0, sources: [{ ...MRPO, ref: "§ 2 Abs. 5 S. 1", page: "S. 115" }] };

export const PSYCHOLOGIE_RULES: readonly StudyRules[] = [
  {
    catalogId: "bsc-psychologie-po2026",
    procedure: "brpo2021-psychologie",
    po: {
      name: "PO 2026",
      from: "WS 2026/27",
      until: null,
      sources: [{ ...BT_BSC_2026, ref: "Art. 2 S. 2", page: "S. 71" }],
    },
    allExamsBy: {
      studySemester: 10,
      wording: NO_FAULT,
      sources: [
        { ...BT_BSC, ref: "§ 13 S. 1", page: "S. 285" },
        { ...BT_BSC, ref: "§ 13 S. 2", page: "S. 285" },
      ],
    },
    trackChoice: null,
    thesis: {
      admission: {
        wording:
          "Bei der Anmeldung im Prüfungsamt bestanden: PSYWISS1, PSYWISS2, PSYALG1, PSYALG2, PSYBIO, PSYSOZ, PSYENTW, PSYPERS, PSYDIG1, PSYSTA1, PSYSTA2, PSYDIAG, PSYMET, PSYKLIN, PSYWIRT, PSYWKM und PSYPAED",
        ects: null,
        sources: [{ ...BT_BSC_2026, ref: "Art. 1 Nr. 1, § 11", page: "S. 70 f." }, THESES_PAGE],
      },
      allocation: bachelorAllocation,
    },
    abroadApplication: erasmus(3, "besonders geeignet ist das 5. Fachsemester"),
    grade: bachelorGrade([{ ...BT_BSC, ref: "§ 15", page: "S. 286" }]),
    additional: NO_ADDITIONAL_BSC,
  },
  {
    catalogId: "bsc-psychologie-po2021",
    procedure: "brpo2021-psychologie",
    po: bachelorPo2021({ ...BT_BSC, ref: "§ 16 S. 2", page: "S. 286" }, { ...BT_BSC_2026, page: "S. 71" }),
    allExamsBy: {
      studySemester: 10,
      wording: NO_FAULT,
      sources: [
        { ...BT_BSC, ref: "§ 13 S. 1", page: "S. 285" },
        { ...BT_BSC, ref: "§ 13 S. 2", page: "S. 285" },
      ],
    },
    trackChoice: null,
    thesis: {
      admission: {
        wording:
          "Bei der Anmeldung im Prüfungsamt bestanden: PSYEINF, PSYALG1, PSYALG2, PSYBIO, PSYSOZ, PSYENTW, PSYPERS, PSYEXP1, PSYEXP2, PSYSTA1, PSYSTA2, PSYDIAG, PSYMET, PSYVERT1 und drei der vier Anwendungsfächer",
        ects: null,
        sources: [{ ...BT_BSC, ref: "§ 11", page: "S. 285" }, THESES_PAGE],
      },
      allocation: bachelorAllocation,
    },
    abroadApplication: erasmus(3, "besonders geeignet ist das 5. Fachsemester"),
    grade: bachelorGrade([{ ...BT_BSC, ref: "§ 15", page: "S. 286" }]),
    additional: NO_ADDITIONAL_BSC,
  },
  {
    catalogId: "bsc-psychologie-polyvalent-po2026",
    procedure: "brpo2021-psychologie",
    po: {
      name: "PO 2026",
      from: "WS 2026/27",
      until: null,
      sources: [{ ...BT_POLY_2026, ref: "Art. 2 S. 2", page: "S. 75" }],
    },
    allExamsBy: {
      studySemester: 10,
      wording: NO_FAULT,
      sources: [
        { ...BT_POLY, ref: "§ 16 S. 1", page: "S. 77" },
        { ...BT_POLY, ref: "§ 16 S. 2", page: "S. 77" },
      ],
    },
    trackChoice: null,
    thesis: {
      admission: {
        wording:
          "Bei der Anmeldung im Prüfungsamt bestanden: PSYEINF, PPSYMED, PSYALG1, PSYALG2, PSYBIO, PSYSOZ, PSYENTW, PSYPERS, PPSYEXP, PSYSTA1, PSYSTA2, PSYMET, PSYKLIN, PSYWIRT oder PSYWKM und PSYPAED",
        ects: null,
        sources: [{ ...BT_POLY_2026, ref: "Art. 1, § 14", page: "S. 75" }, THESES_PAGE],
      },
      allocation: bachelorAllocation,
    },
    abroadApplication: erasmus(3, "besonders geeignet ist das 5. Fachsemester"),
    grade: bachelorGrade([{ ...BT_POLY, ref: "§ 18", page: "S. 78" }]),
    additional: NO_ADDITIONAL_BSC,
  },
  {
    catalogId: "bsc-psychologie-polyvalent-po2021",
    procedure: "brpo2021-psychologie",
    po: bachelorPo2021({ ...BT_POLY, ref: "§ 20 S. 2", page: "S. 78" }, { ...BT_POLY_2026, page: "S. 75" }),
    allExamsBy: {
      studySemester: 10,
      wording: NO_FAULT,
      sources: [
        { ...BT_POLY, ref: "§ 16 S. 1", page: "S. 77" },
        { ...BT_POLY, ref: "§ 16 S. 2", page: "S. 77" },
      ],
    },
    trackChoice: null,
    thesis: {
      admission: {
        wording:
          "Bei der Anmeldung im Prüfungsamt bestanden: PSYEINF, PPSYMED, PSYALG1, PSYALG2, PSYBIO, PSYSOZ, PSYENTW, PSYPERS, PPSYEXP, PSYSTA1, PSYSTA2, PSYMET, PSYKLIN, PSYWIRT oder PSYWKM, PSYPAED, PPSYVERT1 und PPSYPRAK1",
        ects: null,
        sources: [{ ...BT_POLY, ref: "§ 14", page: "S. 77" }, THESES_PAGE],
      },
      allocation: bachelorAllocation,
    },
    abroadApplication: erasmus(3, "besonders geeignet ist das 5. Fachsemester"),
    grade: bachelorGrade([{ ...BT_POLY, ref: "§ 18", page: "S. 78" }]),
    additional: NO_ADDITIONAL_BSC,
  },
  {
    catalogId: "msc-psychologie-po2024",
    procedure: "mrpo2021-psychologie",
    po: {
      name: "PO 2024",
      from: "WS 2024/25",
      until: null,
      sources: [{ ...BT_MSC_2024, ref: "Art. 2 S. 2", page: "S. 132" }],
    },
    allExamsBy: {
      studySemester: 8,
      wording: NO_FAULT,
      sources: [
        { ...BT_MSC, ref: "§ 14 S. 1", page: "S. 291" },
        { ...BT_MSC, ref: "§ 14 S. 2", page: "S. 291" },
      ],
    },
    trackChoice: null,
    thesis: {
      admission: {
        wording: "Module im Umfang von mindestens 60 CP bestanden",
        ects: 60,
        sources: [{ ...BT_MSC, ref: "§ 11", page: "S. 291" }],
      },
      allocation: null,
    },
    abroadApplication: erasmus(1, "besonders geeignet sind das 3. und 4. Fachsemester"),
    grade: {
      wording: "Schnitt aller benoteten Module nach CP gewichtet",
      decimals: 1,
      cut: true,
      sources: [{ ...BT_MSC, ref: "§ 16", page: "S. 292" }],
    },
    additional: NO_ADDITIONAL_MSC,
  },
  {
    catalogId: "msc-psychologie-po2021",
    procedure: "mrpo2021-psychologie",
    po: {
      name: "PO 2021",
      from: "WS 2021/22",
      until: "2028-03-31",
      sources: [
        { ...BT_MSC, ref: "§ 18 S. 2", page: "S. 292" },
        { ...BT_MSC_2024, ref: "Art. 2 S. 3", page: "S. 132" },
      ],
    },
    allExamsBy: {
      studySemester: 8,
      wording: NO_FAULT,
      sources: [
        { ...BT_MSC, ref: "§ 14 S. 1", page: "S. 291" },
        { ...BT_MSC, ref: "§ 14 S. 2", page: "S. 291" },
      ],
    },
    trackChoice: null,
    thesis: {
      admission: {
        wording: "Module im Umfang von mindestens 60 CP bestanden",
        ects: 60,
        sources: [{ ...BT_MSC, ref: "§ 11", page: "S. 291" }],
      },
      allocation: null,
    },
    abroadApplication: erasmus(1, "besonders geeignet sind das 3. und 4. Fachsemester"),
    grade: {
      wording: "Schnitt aller benoteten Module nach CP gewichtet",
      decimals: 1,
      cut: true,
      sources: [{ ...BT_MSC, ref: "§ 16", page: "S. 292" }],
    },
    additional: NO_ADDITIONAL_MSC,
  },
  {
    catalogId: "msc-klinische-psychologie-und-psychotherapie-po2023",
    procedure: "mrpo2021-psychologie",
    po: {
      name: "PO 2023",
      from: "WS 2023/24",
      until: null,
      sources: [{ ...BT_KLIPP, ref: "§ 24 S. 2", page: "S. 241" }],
    },
    allExamsBy: {
      studySemester: 8,
      wording: NO_FAULT,
      sources: [
        { ...BT_KLIPP, ref: "§ 18 S. 1", page: "S. 240" },
        { ...BT_KLIPP, ref: "§ 18 S. 2", page: "S. 240" },
      ],
    },
    trackChoice: null,
    thesis: {
      admission: {
        wording: "Module im Umfang von mindestens 60 CP bestanden und M_KliPP_BQTIII (III-b stationär) erworben",
        ects: 60,
        sources: [{ ...BT_KLIPP, ref: "§ 16", page: "S. 240" }],
      },
      allocation: null,
    },
    abroadApplication: null,
    grade: {
      wording: "Schnitt aller benoteten Module nach CP gewichtet",
      decimals: 1,
      cut: true,
      sources: [{ ...BT_KLIPP, ref: "§ 20", page: "S. 240" }],
    },
    additional: NO_ADDITIONAL_MSC,
  },
];
