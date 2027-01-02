/**
 * The rules of Slavistik over the whole study, next to its catalogs: the B.A. as Hauptfach and Nebenfach under the ordinance of 2012 as
 * amended in 2015 (the Fachbereich Neuphilologie's general part, until 30.09.2032) and under those of 2026 (KRPO), and the M.A. of 2023
 * as amended in 2026 (MRPO). Read 02.01.2027.
 */
import type { RuleSource, StudyRules } from "../types";
import { MRPO_ADDITIONAL, MRPO_GRADE } from "./philSources";

const AMTLBEK =
  "https://uni-tuebingen.de/einrichtungen/verwaltung/i-universitaetsentwicklung-struktur-und-recht/abteilung-3-recht/amtliche-bekanntmachungen/";
const ordinance =
  (doc: string, year: number) =>
  (ref: string, page: string): RuleSource => ({
    doc,
    ref,
    page,
    kind: "ordinance",
    url: `${AMTLBEK}${year}/`,
  });
const bt2012 = ordinance("BT B.A. Slavistik 2012", 2012);
const bt2015 = ordinance("BT B.A. Slavistik, Änderung 2015", 2015);
const bt2017 = ordinance("BT B.A. Slavistik, Änderung 2017", 2017);
const btHf = ordinance("BT Hauptfach Slavistik 2026", 2026);
const btNf = ordinance("BT Nebenfach Slavistik 2026", 2026);
const btMa = ordinance("BT M.A. Slavistik 2023", 2023);
const btMa2026 = ordinance("BT M.A. Slavistik, Änderung 2026", 2026);
const at = ordinance("AT B.A. Neuphilologie 2017", 2017);
const krpo = ordinance("KRPO 2021", 2021);

const AT_GRADE = [at("§ 29 Abs. 2", "S. 191 f."), at("§ 22 Abs. 3 S. 2", "S. 187")];
/** KRPO § 35 (3) S. 2 forms the Fachgesamtnote like a module grade without naming the cut after two decimals, so `cut` is null. */
const KRPO_FACHNOTE = krpo("§ 35 Abs. 3 S. 2", "S. 109");
const KRPO_ADDITIONAL = krpo("§ 2 Abs. 5", "S. 92");
/** 1 April ends a winter semester: the deadline for the next winter lies at the end of an odd study semester. */
const erasmus = (studySemester: number) => ({
  studySemester,
  months: [3],
  wording:
    "Freiwilliges Erasmus-Semester über das Slavische Seminar: spätestens 1. April für das folgende Wintersemester, 1. Oktober für das folgende Sommersemester",
  sources: [
    {
      doc: "Slavisches Seminar, International",
      kind: "office" as const,
      url: "https://uni-tuebingen.de/fakultaeten/philosophische-fakultaet/fachbereiche/neuphilologie/slavisches-seminar/international/",
    },
  ],
});

const B_A_2012 = {
  po: {
    name: "PO 2012",
    from: "WS 2015/16",
    until: "2032-09-30",
  },
  procedure: "at-neuphil-ba-2017",
  allExamsBy: null,
  trackChoice: null,
  additional: null,
} as const;
const B_A_2026 = {
  po: { name: "PO 2026", from: "WS 2026/27", until: null },
  procedure: "krpo2021-uni",
  allExamsBy: null,
  trackChoice: null,
} as const;

export const SLAVISTIK_RULES: readonly StudyRules[] = [
  {
    ...B_A_2026,
    catalogId: "hf-slavistik-po2026",
    po: { ...B_A_2026.po, sources: [btHf("§ 14 S. 2", "S. 175")] },
    thesis: {
      admission: {
        wording: "Die CP der Module, die bis zum 5. Fachsemester vorgesehen sind",
        ects: null,
        sources: [btHf("§ 11", "S. 174"), krpo("§ 29", "S. 107")],
      },
      allocation: null,
    },
    abroadApplication: erasmus(3),
    grade: {
      wording:
        "Fachgesamtnote: 20 % Bachelorarbeit, 80 % Schnitt der übrigen benoteten Module nach CP, ohne die Überfachliche Bildung",
      decimals: 2,
      cut: null,
      sources: [btHf("§ 12", "S. 175"), KRPO_FACHNOTE],
    },
    additional: {
      maxEcts: 30,
      wording: "aus den Modulen des Hauptfachs",
      sources: [btHf("§ 3 Abs. 3", "S. 172"), KRPO_ADDITIONAL],
    },
  },
  {
    ...B_A_2012,
    catalogId: "hf-slavistik-po2012",
    po: {
      ...B_A_2012.po,
      sources: [bt2015("Art. 2", "S. 399"), btHf("§ 14 S. 3 bis 5", "S. 175")],
    },
    thesis: {
      admission: {
        wording: "Bestandene Zwischenprüfung und die Lehrveranstaltungen des 5. Fachsemesters",
        ects: null,
        sources: [bt2012("§ 10 Abs. 1", "S. 881")],
      },
      allocation: null,
    },
    abroadApplication: erasmus(3),
    grade: {
      wording:
        "Fachnote: 20 % Bachelorarbeit, 80 % Schnitt der übrigen benoteten Module nach LP, ohne überfachliche Kompetenzen",
      decimals: 2,
      cut: null,
      sources: [bt2015("§ 12 Abs. 1", "S. 399"), ...AT_GRADE],
    },
  },
  {
    ...B_A_2026,
    catalogId: "nf-slavistik-po2026",
    po: { ...B_A_2026.po, sources: [btNf("§ 10 S. 2", "S. 179")] },
    thesis: null,
    abroadApplication: null,
    grade: {
      wording: "Fachgesamtnote: Schnitt der benoteten Module nach CP",
      decimals: 2,
      cut: null,
      sources: [btNf("§ 8", "S. 179"), KRPO_FACHNOTE],
    },
    additional: {
      maxEcts: 30,
      wording: "aus den Modulen des Nebenfachs",
      sources: [btNf("§ 3 Abs. 3", "S. 177"), KRPO_ADDITIONAL],
    },
  },
  {
    ...B_A_2012,
    catalogId: "nf-slavistik-po2012",
    po: {
      ...B_A_2012.po,
      sources: [bt2015("Art. 2", "S. 399"), bt2017("§ 3 Abs. 5 S. 2", "S. 215"), btNf("§ 10 S. 3 bis 5", "S. 179")],
    },
    thesis: null,
    abroadApplication: null,
    grade: {
      wording: "Fachnote: Schnitt der benoteten Module nach LP",
      decimals: 2,
      cut: null,
      sources: [bt2012("§ 12 Abs. 2", "S. 882"), ...AT_GRADE],
    },
  },
  {
    catalogId: "ma-slavistik-po2023",
    po: {
      name: "PO 2023",
      from: "WS 2023/24",
      until: null,
      sources: [btMa("§ 17 S. 2", "S. 176"), btMa2026("Art. 2 S. 2", "S. 170")],
    },
    procedure: "mrpo2021-uni",
    allExamsBy: null,
    // The Profilbereich is chosen with the application and can change until the end of the re-registration for the 2nd semester,
    // whose day the ordinance leaves open (§ 3 Abs. 2 S. 3).
    trackChoice: null,
    thesis: {
      admission: {
        wording:
          "90 CP aus den bis zum 3. Fachsemester vorgesehenen Modulen; mit nur einer slavischen Sprache begonnen: 81 CP ohne SLA_MA_04.1",
        ects: null,
        sources: [btMa2026("§ 11", "S. 170")],
      },
      allocation: null,
    },
    abroadApplication: erasmus(1),
    grade: {
      wording: "40 % Abschlussmodul, 60 % Schnitt der übrigen benoteten Module nach CP",
      decimals: 2,
      cut: null,
      sources: [btMa("§ 12", "S. 174"), MRPO_GRADE],
    },
    additional: {
      maxEcts: 18,
      wording: "aus den Modulen des Studiengangs",
      sources: [btMa("§ 3 Abs. 4", "S. 170"), MRPO_ADDITIONAL],
    },
  },
];
