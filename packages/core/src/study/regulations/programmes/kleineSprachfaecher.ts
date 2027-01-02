/**
 * The rules of the small language subjects over the whole study: the Hauptfach Deutsch als Zweitsprache, the M.A. Interkulturelle
 * Deutsch-Französische Studien and the Nebenfächer African Literary and Cultural Studies, Indologie (PO 2012 and 2023), Judaistik
 * and Skandinavistik mit Schwerpunkt Mediävistik. Each rule with its paragraph and the page of the Amtliche Bekanntmachungen
 * (read 01.01.2027); what no source says is null. Every `cut` is null: each general part states the cut after two decimals for
 * another grade than this one (gap `gradeTruncation`).
 */
import type { OrientationRetake, RuleSource, StudyRules } from "../types";
import { MRPO_ADDITIONAL, MRPO_GRADE } from "./philSources";

const AMTLBEK =
  "https://uni-tuebingen.de/einrichtungen/verwaltung/i-universitaetsentwicklung-struktur-und-recht/abteilung-3-recht/amtliche-bekanntmachungen/";
const ERASMUS = "https://uni-tuebingen.de/fakultaeten/philosophische-fakultaet/fachbereiche/neuphilologie/";
const ordinance = (doc: string, year: number) => ({ doc, kind: "ordinance" as const, url: `${AMTLBEK}${year}/` });
const KRPO = ordinance("KRPO 2021", 2021);
const KRPO_GRADE = { ...KRPO, ref: "§ 35 Abs. 3 S. 2, § 19 Abs. 3 S. 3", page: "S. 109, 101" };
const KRPO_ADDITIONAL = { ...KRPO, ref: "§ 2 Abs. 5", page: "S. 92" };
const DAZ = ordinance("BT Hauptfach Deutsch als Zweitsprache 2022", 2022);
const EIFA = ordinance("BT M.A. Interkulturelle Deutsch-Französische Studien 2022", 2022);
const ALCS = ordinance("BT Nebenfach African Literary and Cultural Studies 2024", 2024);
const IND = ordinance("BT Nebenfach Indologie/South Asian Studies 2023", 2023);
const IND_2012 = ordinance("BT B.A. Indologie/South Asian Studies 2012", 2012);
const AT_AOW = ordinance("AT B.A. Asien- und Orientwissenschaften 2012", 2012);
const JUD = ordinance("BT Nebenfach Judaistik 2022", 2022);
const SKA = ordinance("BT Nebenfach Skandinavistik mit Schwerpunkt Mediävistik 2016", 2016);
const SKA_2018 = ordinance("BT Nebenfach Skandinavistik mit Schwerpunkt Mediävistik, Änderung 2018", 2018);
const AT_NEUPHIL = ordinance("AT B.A. Neuphilologie 2017", 2017);

/**
 * One retake only for the Orientierungsprüfung, in the semester after its exams: the AT B.A. Asien- und Orientwissenschaften says
 * so, and the AT B.A. Neuphilologie ends the Orientierungsprüfung with FS 3, one semester after its exams.
 */
const orientationRetake = (modules: readonly string[], ...sources: RuleSource[]): OrientationRetake => ({
  modules,
  maxAttempts: 2,
  withinSemesters: [1],
  graceWeeks: null,
  passedRepeatable: false,
  sources,
});

/** What a Nebenfach's ordinance leaves out: no thesis, no track, no last study semester of its own. */
const NEBENFACH = { allExamsBy: null, trackChoice: null, thesis: null, abroadApplication: null };
/** A Nebenfach under the KRPO with a last study semester of its own. */
const LONGER_MAJOR = "bei einem Hauptfach mit 7 oder 8 Semestern Regelstudienzeit 1 oder 2 Semester später";
const grade = (wording: string, ...sources: RuleSource[]) => ({ wording, decimals: 2, cut: null, sources });
const additional = (maxEcts: number | null, part: "Hauptfachs" | "Nebenfachs", source: RuleSource) => ({
  maxEcts,
  wording: `zusätzliche CP aus den Modulen des ${part}, nicht in den Noten`,
  sources: [source, KRPO_ADDITIONAL],
});

export const KLEINE_SPRACHFAECHER_RULES: readonly StudyRules[] = [
  {
    catalogId: "hf-deutsch-als-zweitsprache-po2022",
    po: { name: "PO 2022", from: "WS 2022/23", until: null, sources: [{ ...DAZ, ref: "§ 13 S. 2", page: "S. 137" }] },
    procedure: "krpo2021-uni",
    allExamsBy: null,
    trackChoice: null,
    thesis: {
      admission: {
        wording: "DaZ-BA-01 bis DaZ-BA-06 und DaZ-BA-10",
        ects: null,
        sources: [
          { ...DAZ, ref: "§ 10", page: "S. 137" },
          { ...KRPO, ref: "§ 29", page: "S. 107" },
        ],
      },
      allocation: null,
    },
    abroadApplication: {
      studySemester: 1,
      months: [1],
      day: 31,
      wording:
        "Erasmus beim Deutschen Seminar, für das folgende Winter- und Sommersemester. Ein Auslandssemester ist freiwillig, empfohlen im 3. oder 4. Fachsemester",
      sources: [
        {
          doc: "Deutsches Seminar",
          ref: "Erasmus",
          kind: "website",
          url: `${ERASMUS}deutsches-seminar/international/erasmus/`,
        },
        { doc: "Modulhandbuch B.A. Deutsch als Zweitsprache 2022", ref: "3.3", page: "S. 6", kind: "handbook" },
      ],
    },
    grade: grade(
      "Fachgesamtnote: 20 % Bachelorarbeit, 80 % Schnitt der übrigen benoteten Module nach CP, ohne DaZ-BA-08; DaZ-BA-05, -06, -07 und -13 zählen doppelt",
      { ...DAZ, ref: "§ 12", page: "S. 137" },
      KRPO_GRADE,
    ),
    additional: additional(null, "Hauptfachs", { ...DAZ, ref: "§ 2 Abs. 3", page: "S. 134" }),
  },
  {
    catalogId: "ma-interkulturelle-deutsch-franzoesische-studien-po2022",
    po: { name: "PO 2022", from: "WS 2022/23", until: null, sources: [{ ...EIFA, ref: "§ 15 S. 2", page: "S. 159" }] },
    procedure: "mrpo2021-uni",
    allExamsBy: null,
    trackChoice: null,
    thesis: null,
    abroadApplication: null,
    grade: grade(
      "60 % Abschlussmodul, 40 % Schnitt der übrigen benoteten Module nach CP; Noten aus Aix-en-Provence werden umgerechnet",
      { ...EIFA, ref: "§ 9", page: "S. 158" },
      { ...EIFA, ref: "Anlage 1", page: "S. 160" },
      MRPO_GRADE,
    ),
    additional: {
      maxEcts: null,
      wording: "aus den Modulen des Studiengangs",
      sources: [{ ...EIFA, ref: "§ 3 Abs. 4", page: "S. 156" }, MRPO_ADDITIONAL],
    },
  },
  {
    ...NEBENFACH,
    catalogId: "nf-african-literary-and-cultural-studies-po2024",
    po: { name: "PO 2024", from: "WS 2024/25", until: null, sources: [{ ...ALCS, ref: "§ 12 S. 2", page: "S. 283" }] },
    procedure: "krpo2021-uni",
    allExamsBy: {
      studySemester: 12,
      wording: LONGER_MAJOR,
      sources: [{ ...ALCS, ref: "§ 10", page: "S. 283" }],
    },
    grade: grade(
      "Fachgesamtnote: Schnitt von ALCS-01, -03A oder -03B, -04, -05A oder -05B und -06 nach CP",
      { ...ALCS, ref: "§ 11 S. 1", page: "S. 283" },
      KRPO_GRADE,
    ),
    additional: additional(30, "Nebenfachs", { ...ALCS, ref: "§ 3 Abs. 3", page: "S. 281" }),
  },
  {
    ...NEBENFACH,
    catalogId: "nf-indologie-po2023",
    po: { name: "PO 2023", from: "WS 2023/24", until: null, sources: [{ ...IND, ref: "§ 11 S. 2", page: "S. 246" }] },
    procedure: "krpo2021-uni",
    allExamsBy: {
      studySemester: 12,
      wording: LONGER_MAJOR,
      sources: [{ ...IND, ref: "§ 9", page: "S. 246" }],
    },
    trackChoice: {
      studySemester: 1,
      wording: "Sanskrit, Hindi oder Malayalam ab dem 1. Fachsemester; eine zweite Sprache ist ab dem 5. möglich",
      sources: [{ ...IND, ref: "§ 3, Option A und B", page: "S. 243 f." }],
    },
    grade: grade(
      "Fachgesamtnote: Schnitt aller benoteten Module nach CP",
      { ...IND, ref: "§ 10", page: "S. 246" },
      KRPO_GRADE,
    ),
    additional: additional(30, "Nebenfachs", { ...IND, ref: "§ 2 Abs. 3", page: "S. 243" }),
  },
  {
    ...NEBENFACH,
    catalogId: "nf-indologie-po2012",
    po: {
      name: "PO 2012",
      from: "WS 2012/13",
      until: "2029-09-30",
      sources: [
        { ...IND_2012, ref: "§ 13 S. 2", page: "S. 1194" },
        { ...IND, ref: "§ 11 S. 3", page: "S. 246" },
      ],
    },
    procedure: "aow-ba2012",
    orientationRetake: orientationRetake(
      ["INDBN 01", "INDBN 02"],
      { ...AT_AOW, ref: "§ 9 S. 2", page: "S. 1094" },
      { ...IND_2012, ref: "§ 8 Abs. 2", page: "S. 1193" },
    ),
    grade: grade(
      "Fachnote: Schnitt der benoteten Prüfungsleistungen nach CP",
      { ...IND_2012, ref: "§ 12", page: "S. 1194" },
      { ...AT_AOW, ref: "§ 29 Abs. 2", page: "S. 1104" },
      { ...AT_AOW, ref: "§ 22 Abs. 3 S. 2", page: "S. 1100" },
    ),
    additional: null,
  },
  {
    ...NEBENFACH,
    catalogId: "nf-judaistik-po2022",
    po: { name: "PO 2022", from: "WS 2022/23", until: null, sources: [{ ...JUD, ref: "§ 7 S. 2", page: "S. 249" }] },
    procedure: "krpo2021-uni",
    grade: grade(
      "Fachgesamtnote: Schnitt aller benoteten Module nach CP",
      { ...JUD, ref: "§ 6", page: "S. 249" },
      KRPO_GRADE,
    ),
    additional: additional(30, "Nebenfachs", { ...JUD, ref: "§ 2 Abs. 3", page: "S. 248" }),
  },
  {
    ...NEBENFACH,
    catalogId: "nf-skandinavistik-mediaevistik-po2018",
    po: {
      name: "PO 2018",
      from: "SS 2018",
      until: null,
      sources: [{ ...SKA_2018, ref: "Art. 2 S. 2", page: "S. 11" }],
    },
    procedure: "at-neuphil-ba-2017",
    orientationRetake: orientationRetake(["SKA-BA-01"], { ...AT_NEUPHIL, ref: "§ 9 S. 2 und 3", page: "S. 181" }),
    abroadApplication: {
      studySemester: 3,
      months: [1],
      day: 31,
      wording:
        "Erasmus bei der Abteilung Skandinavistik, für das folgende Studienjahr. Ein Auslandssemester ist empfohlen, aber freiwillig",
      sources: [
        {
          doc: "Abteilung Skandinavistik",
          ref: "Erasmus",
          kind: "website",
          url: `${ERASMUS}englisches-seminar/sections/skandinavistik/studium/erasmus/`,
        },
        { ...SKA, ref: "§ 4a", page: "S. 418" },
      ],
    },
    grade: grade(
      "Fachnote: Schnitt der benoteten Prüfungsleistungen nach CP",
      { ...SKA, ref: "§ 11", page: "S. 420" },
      { ...AT_NEUPHIL, ref: "§ 29 Abs. 2", page: "S. 192" },
      { ...AT_NEUPHIL, ref: "§ 22 Abs. 3 S. 2", page: "S. 187" },
    ),
    additional: null,
  },
];
