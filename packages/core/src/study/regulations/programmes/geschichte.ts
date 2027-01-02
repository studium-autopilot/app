/**
 * The rules of the Seminar für Geschichte's parts over the whole study: Geschichte as a Lehramt subject (B.Ed. and M.Ed.) and
 * Geschichtswissenschaft as Hauptfach and Nebenfach of the B.A.: PO 2024 under the KRPO 2021, and PO 2012 (as amended 2018) under
 * the Fachbereich's own general part of 2012 until 31.03.2029. Taken from the Besondere Teile (the B.Ed.'s with its 2018 amendment),
 * the general parts, the KRPO 2021 and the module handbooks (read 13.12.2026), each with its paragraph and page.
 */
import { AT_BED, AT_MED, atBed, atMed } from "../lehramtSources";
import { orientationRetake } from "../orientationRetake";
import type { RuleSource, StudyRules } from "../types";

/** The examinations office's page with the faculty's current ordinances and handbooks. */
const ORDINANCES =
  "https://uni-tuebingen.de/einrichtungen/verwaltung/iv-studierende/zentrales-pruefungsamt/geisteswissenschaftliche-faecher/pruefungsordnungen-und-modulhandbuecher/aktuell/";
const AMTLBEK =
  "https://uni-tuebingen.de/einrichtungen/verwaltung/i-universitaetsentwicklung-struktur-und-recht/abteilung-3-recht/amtliche-bekanntmachungen/";
const BT_BED = { doc: "BT B.Ed. Geschichte 2015", kind: "ordinance" as const, url: ORDINANCES };
const BT_BED_2018 = { doc: "BT B.Ed. Geschichte, Änderung 2018", kind: "ordinance" as const, url: ORDINANCES };
const BT_MED = { doc: "BT M.Ed. Geschichte 2018", kind: "ordinance" as const, url: ORDINANCES };
const BT_HF = { doc: "BT B.A. Geschichtswissenschaft (Hauptfach) 2024", kind: "ordinance" as const, url: ORDINANCES };
const BT_NF = { doc: "BT B.A. Geschichtswissenschaft (Nebenfach) 2024", kind: "ordinance" as const, url: ORDINANCES };
const KRPO = { doc: "KRPO 2021", kind: "ordinance" as const, url: `${AMTLBEK}2021/` };
const BT_BA_2012 = { doc: "BT B.A. Geschichtswissenschaft 2012", kind: "ordinance" as const, url: ORDINANCES };
const BT_BA_2018 = {
  doc: "BT B.A. Geschichtswissenschaft, Änderung 2018",
  kind: "ordinance" as const,
  url: ORDINANCES,
};
const AT_BA_2012 = { doc: "AT B.A. Geschichtswissenschaft 2012", kind: "ordinance" as const, url: ORDINANCES };
/**
 * The four Grundmodule make up the Zwischenprüfung, some of them the Orientierungsprüfung too, and the exams of both have one retake
 * only: the Orientierungsprüfung's in the next semester, the others' by the semester after next. Which Grundmodule a student counts
 * for the Orientierungsprüfung the app doesn't know, so no retake gets a semester.
 */
const GRUNDMODULE = ["Gesch_BA_GM_1", "Gesch_BA_GM_2", "Gesch_BA_GM_3", "Gesch_BA_GM_4"];
const AT_RETAKE = [
  { ...AT_BA_2012, ref: "§ 9 S. 2, § 13 S. 2", page: "S. 547 f." },
  { ...AT_BA_2012, ref: "§ 27 Abs. 1 S. 1 und Abs. 2 S. 1", page: "S. 555" },
];
const grundmodule = (orientation: string) => ({
  maxAttempts: 2,
  withinSemesters: [],
  wording: `höchstens 2 Versuche, weil alle vier Grundmodule zur Zwischenprüfung gehören. ${orientation} wiederholst du im Semester nach der Prüfung, die übrigen spätestens im 2. Semester danach`,
});
/** The office page still lists the PO 2012's ordinances and handbooks beside the BTs of 2024. */
const OFFICE: RuleSource = {
  doc: "Zentrales Prüfungsamt, Prüfungsordnungen und Modulhandbücher (aktuell), read 13.12.2026",
  ref: "FB3-BA, GES-BA, Modulhandbücher 2012 und 2018",
  kind: "office",
  url: ORDINANCES,
};
/** AT 2012 § 29 Abs. 2 with § 22 Abs. 3 S. 2: two decimals, the rest cut, for the Bachelor-Note; the Fachnote is read the same way. */
const AT_2012_CUT: RuleSource[] = [
  { ...AT_BA_2012, ref: "§ 22 Abs. 3 S. 2", page: "S. 552" },
  { ...AT_BA_2012, ref: "§ 29 Abs. 2", page: "S. 556 f." },
];

const bedExams: RuleSource[] = [
  atBed("§ 8a S. 1"),
  atBed("§ 8a S. 2"),
  { ...AT_BED, ref: "§ 1 Abs. 8 S. 1, 3 und 4", page: "S. 472" },
];
const medExams: RuleSource[] = [
  atMed("§ 8a S. 1"),
  atMed("§ 8a S. 2"),
  { ...AT_MED, ref: "§ 1 Abs. 8 S. 1, 3 und 4", page: "S. 797" },
];
/** AT § 1 Abs. 8: an ancient language the subject requires and the Abitur certificate doesn't show extends the deadline. */
const LANGUAGE_EXTENSION =
  "wer Latinum oder Graecum nicht mit dem Reifezeugnis nachweist, bis zu 2 Semester je Sprache später; darüber entscheidet der Allgemeine Prüfungsausschuss";
const LATINUM_EXTENSION =
  "wer das Latinum nicht mit dem Reifezeugnis nachweist, bis zu 2 Semester später; darüber entscheidet der Allgemeine Prüfungsausschuss";

export const GESCHICHTE_RULES: readonly StudyRules[] = [
  {
    catalogId: "bed-geschichte-po2015",
    po: {
      name: "PO 2015",
      from: "WS 2015/16",
      until: null,
      sources: [
        { ...BT_BED, ref: "§ 9 S. 2", page: "S. 530" },
        { ...BT_BED_2018, ref: "Art. 5", page: "S. 714" },
      ],
    },
    procedure: "bed2015",
    allExamsBy: { studySemester: 12, wording: LANGUAGE_EXTENSION, sources: bedExams },
    trackChoice: null,
    thesis: {
      admission: {
        wording:
          "Bei einer Arbeit in Geschichte: die CP von Gesch_BE_GM_1 bis GM_5 und des Aufbaumoduls der Epoche, in der die Arbeit geschrieben wird",
        ects: null,
        sources: [{ ...BT_BED_2018, ref: "Art. 3 (§ 6)", page: "S. 713" }, atBed("§ 15 Nr. 3")],
      },
      allocation: null,
    },
    abroadApplication: null,
    grade: {
      wording:
        "Fachnote: Gesch_BE_GM_2 bis GM_5 einfach, die beiden Aufbaumodule doppelt; GM_1 und die Bachelorarbeit zählen nicht",
      decimals: 1,
      cut: true,
      sources: [{ ...BT_BED_2018, ref: "Art. 4 (§ 8)", page: "S. 713 f." }, atBed("§ 14 Abs. 3 S. 2")],
    },
    additional: {
      maxEcts: 0,
      wording: "der Besondere Teil sieht keine Vorleistungen Masterstudium vor",
      sources: [
        { ...AT_BED, ref: "§ 3c" },
        { ...BT_BED_2018, ref: "Art. 1 (§ 3 Abs. 2)", page: "S. 712" },
      ],
    },
  },
  {
    catalogId: "hf-geschichtswissenschaft-po2024",
    po: { name: "PO 2024", from: "WS 2024/25", until: null, sources: [{ ...BT_HF, ref: "§ 16 S. 2", page: "S. 272" }] },
    procedure: "krpo2021-uni",
    allExamsBy: null,
    trackChoice: null,
    thesis: {
      admission: {
        wording:
          "Alle Grundmodule und das Aufbaumodul der Epoche, in der die Arbeit geschrieben wird; das Thema nicht aus einer früheren Hausarbeit",
        ects: null,
        sources: [{ ...BT_HF, ref: "§ 14", page: "S. 272" }],
      },
      allocation: null,
    },
    abroadApplication: null,
    grade: {
      wording: "Fachgesamtnote: Bachelorarbeit 20 %, Gesch_BA_GM_1 bis GM_4 je 10 %, die beiden Aufbaumodule je 20 %",
      decimals: 2,
      cut: null,
      sources: [
        { ...BT_HF, ref: "§ 15", page: "S. 272" },
        { ...KRPO, ref: "§ 35 Abs. 3 S. 2", page: "S. 109" },
      ],
    },
    additional: {
      maxEcts: 0,
      wording: "der Besondere Teil lässt keine zusätzlichen CP zu",
      sources: [
        { ...KRPO, ref: "§ 2 Abs. 5 S. 1", page: "S. 92" },
        { ...BT_HF, ref: "§ 3 Abs. 2", page: "S. 267" },
      ],
    },
  },
  {
    catalogId: "med-geschichte-po2018",
    po: { name: "PO 2018", from: "WS 2018/19", until: null, sources: [{ ...BT_MED, ref: "§ 9", page: "S. 873" }] },
    procedure: "med2018",
    allExamsBy: { studySemester: 8, wording: LATINUM_EXTENSION, sources: medExams },
    trackChoice: null,
    thesis: {
      admission: {
        wording:
          "Bei einer Arbeit in Geschichte: das Aufbaumodul der Epoche (oder Geschichtsdidaktik), Latinum, Englisch und eine weitere moderne Fremdsprache; das Schulpraxissemester bestanden",
        ects: null,
        sources: [{ ...BT_MED, ref: "§ 6", page: "S. 872" }, atMed("§ 15 Nr. 4"), atMed("§ 15 Nr. 5")],
      },
      allocation: null,
    },
    abroadApplication: null,
    grade: {
      wording: "Fachnote: Gesch_ME_AM_1, AM_2 und AM_3 je 20 %, AM_4 40 %, ohne die Masterarbeit",
      decimals: 1,
      cut: true,
      sources: [{ ...BT_MED, ref: "§ 8 S. 2 und 3", page: "S. 873" }, atMed("§ 14 Abs. 3 S. 2")],
    },
    additional: { maxEcts: 21, wording: "über alle Bereiche zusammen", sources: [atMed("§ 1 Abs. 4 S. 4")] },
  },
  {
    catalogId: "nf-geschichtswissenschaft-po2024",
    po: { name: "PO 2024", from: "WS 2024/25", until: null, sources: [{ ...BT_NF, ref: "§ 12 S. 2", page: "S. 277" }] },
    procedure: "krpo2021-uni",
    allExamsBy: {
      studySemester: 12,
      wording: "mit einem Hauptfach von 7 oder 8 Semestern 1 oder 2 Semester später",
      sources: [
        { ...BT_NF, ref: "§ 10 S. 1", page: "S. 277" },
        { ...BT_NF, ref: "§ 10 S. 2", page: "S. 277" },
      ],
    },
    trackChoice: null,
    thesis: null,
    abroadApplication: null,
    grade: {
      wording:
        "Fachgesamtnote: 70 % der Schnitt der vier Grundmodule nach CP, 30 % der Schnitt der beiden Aufbaumodule",
      decimals: 2,
      cut: null,
      sources: [
        { ...BT_NF, ref: "§ 11", page: "S. 277" },
        { ...KRPO, ref: "§ 35 Abs. 3 S. 2", page: "S. 109" },
      ],
    },
    additional: {
      maxEcts: 30,
      sources: [
        { ...BT_NF, ref: "§ 3 Abs. 3", page: "S. 275" },
        { ...KRPO, ref: "§ 2 Abs. 5 S. 1", page: "S. 92" },
      ],
    },
  },
  {
    catalogId: "hf-geschichtswissenschaft-po2012",
    po: {
      name: "PO 2012",
      from: "WS 2012/13",
      until: "2029-03-31",
      sources: [
        { ...BT_BA_2012, ref: "§ 13 S. 2", page: "S. 568" },
        { ...BT_BA_2018, ref: "Art. 2", page: "S. 2" },
        { ...BT_HF, ref: "§ 16 S. 3", page: "S. 272" },
        OFFICE,
      ],
    },
    procedure: "geschichte-ba2012",
    orientationRetake: orientationRetake(
      GRUNDMODULE,
      grundmodule("Grundmodul 1 und das zweite Modul der Orientierungsprüfung"),
      [...AT_RETAKE, { ...BT_BA_2012, ref: "§ 8 Abs. 3, § 9 Abs. 3", page: "S. 566" }],
    ),
    allExamsBy: null,
    trackChoice: null,
    thesis: {
      admission: {
        wording: "Die Zwischenprüfung im Hauptfach und das Aufbaumodul der Epoche, aus der das Thema stammt",
        ects: null,
        sources: [
          { ...BT_BA_2012, ref: "§ 10 Abs. 1", page: "S. 566 f." },
          { ...AT_BA_2012, ref: "§ 23", page: "S. 553" },
        ],
      },
      allocation: null,
    },
    abroadApplication: null,
    grade: {
      wording:
        "Fachnote: Note der Zwischenprüfung (Gesch_BA_GM_1 bis GM_4 nach CP) 40 %, die beiden Aufbaumodule je 20 %, Bachelorarbeit 20 %",
      decimals: 2,
      cut: null,
      sources: [
        { ...BT_BA_2012, ref: "§ 12 Abs. 1", page: "S. 567" },
        { ...BT_BA_2012, ref: "§ 9 Abs. 5", page: "S. 566" },
        ...AT_2012_CUT,
      ],
    },
    additional: null,
  },
  {
    catalogId: "nf-geschichtswissenschaft-po2012",
    po: {
      name: "PO 2012",
      from: "WS 2012/13",
      until: "2029-03-31",
      sources: [
        { ...BT_BA_2012, ref: "§ 13 S. 2", page: "S. 568" },
        { ...BT_BA_2018, ref: "Art. 2", page: "S. 2" },
        { ...BT_NF, ref: "§ 12 S. 3", page: "S. 277 f." },
        OFFICE,
      ],
    },
    procedure: "geschichte-ba2012",
    orientationRetake: orientationRetake(GRUNDMODULE, grundmodule("Die Module der Orientierungsprüfung (12 CP)"), [
      ...AT_RETAKE,
      { ...BT_BA_2012, ref: "§ 8 Abs. 4, § 9 Abs. 4", page: "S. 566" },
    ]),
    allExamsBy: null,
    trackChoice: null,
    thesis: null,
    abroadApplication: null,
    grade: {
      wording:
        "Fachnote: Note der Zwischenprüfung (Gesch_BA_GM_1 bis GM_4 nach CP) 70 %, die beiden Teil-Aufbaumodule je 15 %",
      decimals: 2,
      cut: null,
      sources: [
        { ...BT_BA_2012, ref: "§ 12 Abs. 2", page: "S. 567" },
        { ...BT_BA_2012, ref: "§ 9 Abs. 5", page: "S. 566" },
        ...AT_2012_CUT,
      ],
    },
    additional: null,
  },
];
