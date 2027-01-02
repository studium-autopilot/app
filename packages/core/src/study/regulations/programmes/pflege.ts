/**
 * The rules of the B.Sc. Pflege, which Tübingen runs with the Hochschule Esslingen, over the whole study: its Allgemeine and
 * Besondere Teile of 2020 and 2025. Six (2020: five) of its modules are the state exam for the licence to practise, which has its own
 * Prüfungsausschuss and a day to register that only the Regierungspräsidium Tübingen sets.
 */
import { atPflege2020, atPflege2025, btPflege2020, btPflege2025 } from "../generalPartsMedizintechnikPflege";
import type { RuleSource, StudyRules } from "../types";

interface Version {
  year: 2020 | 2025;
  from: StudyRules["po"]["from"];
  until: StudyRules["po"]["until"];
  validity: readonly RuleSource[];
  /** The state exam's parts, by module. */
  parts: string;
  partSources: readonly RuleSource[];
  /** What the application shows, beside an identity card. */
  application: string;
  applicationSource: RuleSource;
  failedSource: RuleSource;
  admission: { wording: string; ects: number; source: RuleSource };
  weeks: number;
  weeksSource: RuleSource;
  allExams: RuleSource;
  grade: RuleSource;
}

const rules = (version: Version): StudyRules => ({
  catalogId: `bsc-pflege-po${version.year}`,
  po: { name: `PO ${version.year}`, from: version.from, until: version.until, sources: version.validity },
  procedure: `pflege-at${version.year}`,
  allExamsBy: {
    studySemester: 14,
    wording: "länger in begründeten Fällen, mit Zustimmung des Regierungspräsidiums",
    sources: [version.allExams],
  },
  trackChoice: null,
  thesis: {
    admission: {
      wording: `${version.admission.wording}. Bearbeitungszeit ${version.weeks} Wochen`,
      ects: version.admission.ects,
      sources: [version.admission.source, version.weeksSource],
    },
    allocation: null,
  },
  abroadApplication: null,
  grade: {
    wording: "Nach ECTS gewichtet, die Bachelorarbeit doppelt; die staatliche Prüfung hat dazu eine eigene Gesamtnote",
    decimals: 1,
    cut: true,
    sources: [version.grade],
  },
  additional: null,
  further: [
    { title: "Staatliche Prüfung", wording: version.parts, sources: version.partSources },
    {
      title: "Anmeldung zur staatlichen Prüfung",
      wording: `Zusätzlich zur Anmeldung zu den Modulprüfungen, bis zu einem Termin, den das Regierungspräsidium Tübingen festlegt; frag früh beim Prüfungsamt danach. ${version.application} Zulassung und Prüfungstermine bekommst du spätestens zwei Wochen vor der ersten Prüfung`,
      sources: [version.applicationSource],
    },
    {
      title: "Teil der staatlichen Prüfung nicht bestanden",
      wording:
        "Jede Klausur, mündliche und praktische Prüfung lässt sich einmal wiederholen, auf Antrag bei den Vorsitzenden ihres Prüfungsausschusses. Wer alle schriftlichen Teile, alle praktischen oder alles wiederholt, braucht davor in der Regel eine zusätzliche Ausbildung",
      sources: [version.failedSource],
    },
  ],
});

export const PFLEGE_RULES: readonly StudyRules[] = [
  rules({
    year: 2025,
    from: "WS 2025/26",
    until: null,
    validity: [atPflege2025("§ 50 S. 2", "S. 265"), btPflege2025("§ 19 S. 2", "S. 275")],
    parts:
      "Schriftlich vier Klausuren von mindestens 120 Minuten (Module 1.12, 1.13 und 1.15), mündlich 1.14 und 1.15, praktisch 3.7 und 3.8. Jede muss mindestens „ausreichend“ sein",
    partSources: [btPflege2025("§§ 11 bis 15", "S. 271 ff."), atPflege2025("§ 40 Abs. 1", "S. 261")],
    application:
      "Nötig sind 135 ECTS, die Nachweise der bis dahin vorgesehenen Module und eine beglaubigte Abschrift von Personalausweis oder Reisepass.",
    applicationSource: atPflege2025("§ 36", "S. 260"),
    failedSource: atPflege2025("§ 40 Abs. 2 bis 4", "S. 261 f."),
    admission: { wording: "Mindestens 115 ECTS", ects: 115, source: btPflege2025("§ 10", "S. 271") },
    weeks: 12,
    weeksSource: atPflege2025("§ 29 Abs. 4", "S. 256"),
    allExams: btPflege2025("§ 17", "S. 274"),
    grade: btPflege2025("§ 18", "S. 275"),
  }),
  rules({
    year: 2020,
    from: "WS 2020/21",
    until: "2031-09-30",
    validity: [btPflege2020("§ 19 S. 2", "S. 905"), atPflege2025("§ 50 S. 3 und 5", "S. 265 f.")],
    parts:
      "Schriftlich drei Klausuren von mindestens 120 Minuten (Module 1.12, 1.13 und 1.14), mündlich 1.15, praktisch 4.6. Jede muss mindestens „ausreichend“ sein",
    partSources: [btPflege2020("§§ 11 bis 15", "S. 901 ff."), atPflege2020("§ 40 Abs. 1", "S. 890")],
    application:
      "Nötig sind die Nachweise der bis dahin vorgesehenen Module und eine beglaubigte Abschrift von Personalausweis oder Reisepass.",
    applicationSource: atPflege2020("§ 36", "S. 888"),
    failedSource: atPflege2020("§ 40 Abs. 2 bis 4", "S. 890"),
    admission: {
      wording: "Mindestens 150 ECTS aus den Modulen 1.1 bis 4.7, ohne die Module der staatlichen Prüfung",
      ects: 150,
      source: btPflege2020("§ 10", "S. 901"),
    },
    weeks: 11,
    weeksSource: atPflege2020("§ 29 Abs. 4", "S. 884"),
    allExams: btPflege2020("§ 17", "S. 904"),
    grade: btPflege2020("§ 18", "S. 904"),
  }),
];
