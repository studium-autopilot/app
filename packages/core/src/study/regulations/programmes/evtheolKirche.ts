/**
 * The rules of the two degrees for the Protestant ministry over the whole study, next to their catalogs: the Kirchlicher Abschluss
 * (the Württemberg church's Prüfungsordnung I of 2010, amended in 2025) and the Diplom (the faculty's ordinance of 2019). Both are
 * built alike and share the Geschäftsstelle Examen, which registers their Zwischenprüfung and final exam, never Alma. What happens
 * after a missed Zwischenprüfung the Prüfungsausschuss decides, so the app says that and no more.
 */
import { diplom, examOffice, po1 } from "../generalPartsEvtheol";
import type { RuleSource, StudyRules } from "../types";

interface Version {
  catalogId: string;
  po: StudyRules["po"];
  procedure: string;
  exam: string;
  languages: readonly RuleSource[];
  /** The second compulsory Studienberatung's day, which the two ordinances set apart. */
  counselling: string;
  /** The modules the Zwischenprüfung asks for. */
  basics: string;
  intermediate: readonly RuleSource[];
  parts: readonly RuleSource[];
  registration: readonly RuleSource[];
  finalRequires: string;
  requires: readonly RuleSource[];
  final: readonly RuleSource[];
  grade: readonly RuleSource[];
}

const rules = (version: Version): StudyRules => ({
  catalogId: version.catalogId,
  po: version.po,
  procedure: version.procedure,
  // Only the Zwischenprüfung has a last semester (the catalog's `orientation`), not the study.
  allExamsBy: null,
  trackChoice: null,
  thesis: null,
  abroadApplication: null,
  grade: {
    wording: `Mittel aus den neun Prüfungen im ${version.exam}; die Noten der Module davor zählen nicht`,
    decimals: 1,
    cut: true,
    sources: version.grade,
  },
  additional: null,
  further: [
    {
      title: "Latinum, Graecum und Hebraicum",
      wording:
        "Alle drei brauchst du vor der Anmeldung zur Zwischenprüfung. Jede Sprache, die nicht im Abiturzeugnis steht, verlängert Regelstudienzeit und Frist um ein Semester, zusammen höchstens um zwei. Die App rechnet ohne diese Verlängerung",
      sources: version.languages,
    },
    {
      title: "Zwischenprüfung: Voraussetzungen",
      wording: `Die drei Sprachen, Biblicum und Philosophicum, ${version.basics} und zwei Proseminararbeiten: eine in Altem oder Neuem Testament, eine in Kirchengeschichte oder Systematischer Theologie. Dazu zwei Studienberatungen, zu Beginn des 1. Semesters und ${version.counselling}`,
      sources: version.intermediate,
    },
    {
      title: "Zwischenprüfung: Anmeldung und Frist",
      wording:
        "Anmelden bei der Geschäftsstelle Examen zu Beginn des Semesters, in dem du sie ablegst: meist Mitte November oder Mitte Mai. Vorgesehen ist sie am Ende des 4. Fachsemesters, spätestens am Ende des 6., mit nachgeholten Sprachen bis zu zwei Semester später. Wird es knapp, sprich früh mit dem Studiendekanat; über eine Verlängerung entscheidet der Prüfungsausschuss auf schriftlichen Antrag",
      sources: [...version.registration, examOffice("Anmeldungen zur Zwischenprüfung und zum Examen")],
    },
    {
      title: "Zwischenprüfung: Ablauf",
      wording:
        "Eine Klausur von drei Stunden in Altem oder Neuem Testament und zwei mündliche Prüfungen von je 20 Minuten. Eine mündliche kannst du vorziehen; melde sie mindestens vier Wochen vorher und mindestens vier Wochen vor Semesterende bei der Geschäftsstelle an",
      sources: version.parts,
    },
    {
      title: `${version.exam}: Anmeldung`,
      wording: `Zwei Semester vor dem Prüfungssemester bei der Geschäftsstelle Examen, meist Mitte Januar oder Ende Juni. ${version.finalRequires}`,
      sources: [...version.requires, examOffice("Anmeldungen zur Zwischenprüfung und zum Examen")],
    },
    {
      title: `${version.exam}: Ablauf`,
      wording:
        "Eine wissenschaftliche Hausarbeit in 12 Wochen, abgegeben spätestens vier Wochen vor den Klausuren, dann drei Klausuren von vier Stunden und fünf mündliche Prüfungen",
      sources: version.final,
    },
  ],
});

const REQUIRES =
  "Nötig sind die Zwischenprüfung, das abgeschlossene Hauptstudium, drei Hauptseminararbeiten in drei Fächern (in Altem und Neuem Testament, Kirchengeschichte und Systematischer Theologie je eine Pro- oder Hauptseminararbeit), eine Predigtarbeit, ein Unterrichtsentwurf und ein erweitertes Führungszeugnis, das höchstens drei Monate alt ist";

export const EVTHEOL_KIRCHE_RULES: readonly StudyRules[] = [
  rules({
    catalogId: "evtheol-kirchlicher-abschluss-po2010",
    po: { name: "PO I 2010", from: "WS 2010/11", until: null, sources: [po1("§ 40 Abs. 1, § 41 Abs. 1")] },
    procedure: "evtheol-po1-2010",
    exam: "Examen",
    languages: [po1("§ 2 Abs. 1, Nr. 2.1, § 17 Abs. 4")],
    counselling: "spätestens am Ende des 2. Semesters",
    basics: "die Module des Grundstudiums außer Praktikum und Wahlbereich",
    intermediate: [po1("§ 17 Abs. 3")],
    parts: [po1("§§ 19 bis 21")],
    registration: [po1("§ 2 Abs. 2, § 17 Abs. 1 und 4")],
    finalRequires: `${REQUIRES}. Dazu die Aufnahme in die Liste der württembergischen Theologiestudierenden`,
    requires: [po1("§ 28")],
    final: [po1("§§ 31 bis 34")],
    grade: [po1("§ 13, § 35 Abs. 2")],
  }),
  rules({
    catalogId: "evtheol-diplom-po2019",
    po: { name: "PO 2019", from: "WS 2019/20", until: null, sources: [diplom("§ 41 S. 2", "S. 363")] },
    procedure: "evtheol-diplom2019",
    exam: "Abschlussprüfung",
    languages: [diplom("§ 2 Abs. 2, § 19 Abs. 4", "S. 341, 352")],
    counselling: "am Ende des ersten Semesters ohne Sprachkurs",
    basics: "alle Module des Grundstudiums",
    intermediate: [diplom("§ 19 Abs. 3", "S. 351 f.")],
    parts: [diplom("§§ 21 bis 23", "S. 353 f.")],
    registration: [diplom("§ 2 Abs. 3, § 19 Abs. 1 und 4", "S. 341, 351 f.")],
    finalRequires: REQUIRES,
    requires: [diplom("§ 29", "S. 355 ff.")],
    final: [diplom("§§ 32 bis 35", "S. 358 ff.")],
    grade: [diplom("§ 14, § 36 Abs. 2", "S. 348 f., 362")],
  }),
];
