/**
 * The rules of the Katholisch-Theologische Fakultät's degrees outside the Lehramt: the B.A. as Hauptfach and Nebenfach, the Magister
 * Theologiae and the Theologische Hauptprüfung, which has the Magister's modules and the diocese's ordinance. Each rule with its
 * paragraph and page (read 02.01.2027). Languages shift every deadline: by two semesters each in the B.A., by one in the others.
 */
import {
  kathBa,
  kathBa2019,
  kathBaAt,
  kathBaHandbook,
  kirchlich,
  magister,
  magister2016,
  magister2021,
  magisterHandbook,
} from "../theologySources";
import type { FurtherRule, RuleSource, StudyRules } from "../types";

const BA_PO = {
  name: "PO 2015",
  from: "WS 2015/16",
  until: null,
  sources: [kathBa("§ 11 Abs. 1", "S. 630"), kathBa2019("Art. 2", "S. 541")],
} as const;
const BA_EXAMS = {
  studySemester: 12,
  wording: "je Sprache, die erst im Studium gelernt wird, zwei Semester später",
  sources: [kathBaAt("§ 16 Abs. 2 S. 1 und 4", "S. 611")],
};
const ABROAD =
  "Ein Semester im Ausland empfiehlt die Fakultät allen, ohne festes Fachsemester; etwa ein Jahr vorher zur Studienfachberatung";
const BA_CUT = [kathBaAt("§ 20 Abs. 2", "S. 616")];
const baFurther = (languages: string, handbook: RuleSource): readonly FurtherRule[] => [
  {
    title: "Sprachnachweise",
    wording: `${languages} vor dem Hauptstudium, also bis zum Ende des 2. Fachsemesters; jede Sprache, die erst im Studium gelernt wird, gibt zwei Semester mehr`,
    sources: [kathBa("§ 2 Abs. 3", "S. 626"), kathBaAt("§ 3", "S. 605")],
  },
  {
    title: "Orientierungsstudium",
    wording:
      "Bis zum Ende des 2. Fachsemesters, sonst mit Pflichtberatung im Studiendekanat; nach dem 4. Fachsemester erlischt der Prüfungsanspruch. Das Hauptstudium beginnt in der Regel erst danach",
    sources: [kathBaAt("§ 12", "S. 609 f."), kathBa("§ 8 Abs. 2, § 3 Abs. 4", "S. 629, 626")],
  },
  {
    title: "Auslandssemester",
    wording: `${ABROAD}. Auf Antrag zählen bis zu zwei Semester im Ausland nicht zur Regelstudienzeit`,
    sources: [handbook, kathBa("§ 7 Abs. 2 S. 2", "S. 629")],
  },
  {
    // § 20 Abs. 2 S. 3: nobody has explained it, so every grade formed with it is marked as an estimate.
    title: "Abschlussnote und Notenstufe",
    wording:
      "Die Ordnung passt den Schnitt am Ende „nach oben hin“ an eine Notenstufe an und sagt nicht, ob das die bessere ist. Hier steht der Schnitt, deshalb „geschätzt“",
    sources: [kathBa("§ 10 Abs. 1 S. 3 und 5", "S. 630"), ...BA_CUT],
  },
];

/** The two five-year degrees: one set of modules, the same numbers, each under its own ordinance. */
function magisterRules(input: {
  catalogId: string;
  procedure: string;
  po: StudyRules["po"];
  /** Who decides and what the degree is, where only one of the two has it. */
  own: readonly FurtherRule[];
  at: Readonly<
    Record<"languages" | "orientation" | "phases" | "papers" | "abroad" | "thesis" | "final" | "grade", RuleSource[]>
  >;
}): StudyRules {
  const { catalogId, procedure, po, own, at } = input;
  return {
    catalogId,
    po,
    procedure,
    allExamsBy: null,
    trackChoice: null,
    thesis: {
      admission: {
        wording:
          "Ab Beginn der Vertiefungsphase, also nach MGP 1 bis MGP 9; der Antrag in der Regel bis zum Beginn ihres 4. Semesters",
        ects: null,
        sources: at.thesis,
      },
      allocation: null,
    },
    abroadApplication: null,
    grade: {
      wording:
        "70 % Schnitt der 19 Modulprüfungen (MOP 1 bis 5, MGP 1 bis 8, MVP 1 bis 6; schon auf eine Nachkommastelle gekürzt), 20 % Magisterarbeit, 10 % Schlussprüfung",
      decimals: 1,
      cut: true,
      sources: at.grade,
    },
    additional: null,
    further: [
      ...own,
      {
        title: "Sprachnachweise",
        wording:
          "Latein, Griechisch und Hebräisch vor der Grundlagenphase, also bis zum Ende des 2. Fachsemesters; jede Sprache, die erst im Studium gelernt wird, gibt ein Semester mehr",
        sources: at.languages,
      },
      {
        title: "Orientierungsphase",
        wording:
          "MOP 1 bis MOP 5 bis zum Ende des 2. Fachsemesters, sonst mit Pflichtberatung; nach dem 4. Fachsemester erlischt der Prüfungsanspruch",
        sources: at.orientation,
      },
      {
        title: "Grundlagen- und Vertiefungsphase",
        wording:
          "Jede Phase setzt in der Regel die vorige voraus. Die Grundlagenphase dauert 4 Semester, höchstens 6 ab ihrem Beginn, die Vertiefungsphase 4, höchstens 7; danach erlischt der Prüfungsanspruch",
        sources: at.phases,
      },
      {
        title: "Hausarbeiten",
        wording:
          "Mindestens sechs im ganzen Studium: in MOP 1 und MOP 2, dann je zwei in der Grundlagen- und der Vertiefungsphase. Davon mindestens eine je Fächergruppe und eine weitere aus der Teilgruppe, die in der Systematischen (Dogmatik, Theologische Ethik) oder der Praktischen Theologie (Religionspädagogik / Liturgie, Praktische Theologie / Kirchenrecht) noch fehlt. In der Grundlagenphase dazu mindestens zwei mündliche Prüfungen und zwei Klausuren. Abmelden bis vier Wochen vor Semesterende",
        sources: [...at.papers, magisterHandbook("Grundlagenphase, Vertiefungsphase", "S. 30, 51")],
      },
      {
        title: "Schlussprüfung",
        wording:
          "In der Regel nach MVP 1 bis MVP 6: 20 Minuten im Schwerpunktfach und 20 Minuten über Grundlagen der Katholischen Theologie",
        sources: at.final,
      },
      {
        title: "Auslandssemester",
        wording: `${ABROAD}. Mit einem Learning Agreement über das Studiendekanat, vor der Abreise geschlossen, und mindestens 4 CP Theologie je Semester zählen auf Antrag bis zu zwei Semester im Ausland nicht zur Regelstudienzeit, höchstens eins je Phase, wenn du in beiden weg warst; dazu werden auf Antrag höchstens 10 CP in MGP 9 und MVP 7 anerkannt`,
        sources: [magisterHandbook("Mobilitätsfenster", "S. 18"), ...at.abroad],
      },
    ],
  };
}

export const CATHOLIC_THEOLOGY_DEGREE_RULES: readonly StudyRules[] = [
  {
    catalogId: "hf-katholische-theologie-po2015",
    po: BA_PO,
    procedure: "kaththeol-ba2015",
    allExamsBy: BA_EXAMS,
    trackChoice: null,
    thesis: {
      admission: {
        wording:
          "Orientierungsstudium in Haupt- und Nebenfach, Latein und (Bibel-)Griechisch, 21 CP überfachliche Kompetenzen und die Lehrveranstaltungen des Hauptstudiums mit ihren Studienleistungen",
        ects: null,
        sources: [kathBaAt("§ 22", "S. 617"), kathBa2019("Art. 1 Nr. 1 (§ 9 Abs. 1)", "S. 541")],
      },
      allocation: null,
    },
    abroadApplication: null,
    grade: {
      wording:
        "Abschlussnote im Hauptfach: 75 % Schnitt der Prüfungen aus BAOS 1 bis BAOS 4 und BAHS 1 bis BAHS 5, 25 % Bachelorarbeit",
      decimals: 1,
      cut: true,
      unconfirmed: true,
      sources: [kathBa("§ 10 Abs. 1", "S. 630"), ...BA_CUT],
    },
    additional: null,
    further: baFurther("Latein und (Bibel-)Griechisch", kathBaHandbook("Hauptfach")("Mobilitätsfenster", "S. 14")),
  },
  {
    catalogId: "nf-katholische-theologie-po2015",
    po: BA_PO,
    procedure: "kaththeol-ba2015",
    allExamsBy: BA_EXAMS,
    trackChoice: null,
    thesis: null,
    abroadApplication: null,
    grade: {
      wording: "Abschlussnote im Nebenfach: Schnitt der Prüfungen aus NFOS 1, NFOS 2 und NFHS 1 bis NFHS 5",
      decimals: 1,
      cut: true,
      unconfirmed: true,
      sources: [kathBa2019("Art. 1 Nr. 3 (§ 10 Abs. 2)", "S. 541"), ...BA_CUT],
    },
    additional: null,
    further: baFurther(
      "Latein, (Bibel-)Griechisch oder Hebräisch",
      kathBaHandbook("Nebenfach")("Mobilitätsfenster", "S. 12"),
    ),
  },
  magisterRules({
    catalogId: "magister-theologiae-po2015",
    procedure: "kaththeol-mag2015",
    po: {
      name: "PO 2015",
      from: "WS 2015/16",
      until: null,
      sources: [magister("§ 36 Abs. 1 S. 2", "S. 653"), magister2021("Art. 2 S. 2", "S. 246")],
    },
    own: [],
    at: {
      languages: [magister("§ 5", "S. 634 f.")],
      orientation: [magister("§ 25", "S. 648")],
      phases: [magister("§ 4 Abs. 4", "S. 634"), magister("§ 28", "S. 648 f."), magister("§ 30 Abs. 6", "S. 650")],
      papers: [magister("§ 12c Abs. 1, § 6", "S. 639, 635"), magister2016("Art. 1 Nr. 5 (§ 17 Abs. 1 S. 2)", "S. 746")],
      abroad: [magister("§ 21 Abs. 2 und 3", "S. 646 f."), magister("§ 28 Abs. 1 S. 2", "S. 648 f.")],
      thesis: [magister("§ 30 Abs. 3", "S. 649")],
      final: [magister("§ 30 Abs. 4, § 33", "S. 649, 652")],
      grade: [magister("§ 34 Abs. 2 und 3, § 16 Abs. 2", "S. 652 f., 643"), magister2021("Art. 1 (§ 34)", "S. 246")],
    },
  }),
  magisterRules({
    catalogId: "theologische-hauptpruefung-po2015",
    procedure: "kaththeol-kirche2015",
    po: { name: "PO 2015", from: "WS 2015/16", until: null, sources: [kirchlich("§ 36 Abs. 1", "S. 32")] },
    own: [
      {
        title: "Kirchlicher Abschluss",
        wording:
          "Die Module sind die des Magisters, den Grad „Magister theologiae (Kirchlicher Abschluss)“ verleiht der Bischof von Rottenburg-Stuttgart. Anträge entscheiden Prüfungsamt und Prüfungsausschuss der Diözese. Beim Wechsel zwischen beiden Studiengängen werden die erbrachten Leistungen anerkannt",
        sources: [kirchlich("§ 3", "S. 4"), kirchlich("§ 13", "S. 15")],
      },
    ],
    at: {
      languages: [kirchlich("§ 5", "S. 5")],
      orientation: [kirchlich("§ 25", "S. 24")],
      phases: [kirchlich("§ 4 Abs. 4", "S. 5"), kirchlich("§ 28", "S. 25"), kirchlich("§ 30 Abs. 6", "S. 27")],
      papers: [kirchlich("§ 12c Abs. 1, § 6", "S. 12 f., 5 f."), kirchlich("§ 17 Abs. 1 S. 2", "S. 19")],
      abroad: [kirchlich("§ 21 Abs. 2 und 3", "S. 22 f."), kirchlich("§ 28 Abs. 1 S. 2", "S. 25")],
      thesis: [kirchlich("§ 30 Abs. 3", "S. 26 f.")],
      final: [kirchlich("§ 30 Abs. 4, § 33", "S. 27, 30")],
      grade: [kirchlich("§ 34 Abs. 2 und 3, § 16 Abs. 2", "S. 31, 18")],
    },
  }),
];
