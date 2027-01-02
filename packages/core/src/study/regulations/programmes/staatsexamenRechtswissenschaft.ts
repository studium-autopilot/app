/**
 * The rules of the Staatsexamen Rechtswissenschaft (Erste juristische Prüfung) over the whole study, next to its catalog: the faculty's
 * StudPrO 2019 (Lesefassung of 16.12.2024) for the Orientierungsprüfung, Zwischenprüfung, Übungen and Schwerpunkt, the state's JAPrO for
 * the Staatsprüfung and the total grade. What only the Landesjustizprüfungsamt decides, the app says it decides.
 */
import { announcement, japro, llb, llbPage, ljpa, studPro } from "../generalPartsJura";
import type { RuleSource, StudyRules } from "../types";

/** The faculty's notice of 17.12.2026 that Schwerpunktbereich 4a hands out its last Studienarbeiten. */
const focusNotice: RuleSource = {
  doc: "Juristische Fakultät",
  ref: "Schwerpunktbereiche, Mitteilung vom 17.12.2026",
  kind: "office",
  url: "https://uni-tuebingen.de/fakultaeten/juristische-fakultaet/studium/im-studium/schwerpunktbereiche/allgemeine-informationen-und-aktuelles/",
};

export const STAATSEXAMEN_RECHTSWISSENSCHAFT_RULES: readonly StudyRules[] = [
  {
    catalogId: "stex-rechtswissenschaft-po2019",
    po: { name: "StudPrO 2019", from: null, until: null, sources: [studPro("§ 34 Abs. 1", "S. 18")] },
    procedure: "jura-studpro2019",
    // Only the Orientierungsprüfung and the Zwischenprüfung have a last semester (`furtherDeadlines`), not the study.
    allExamsBy: null,
    trackChoice: null,
    thesis: null,
    abroadApplication: null,
    grade: {
      wording: "In Punkten: Staatsprüfung 70 %, Universitätsprüfung 30 %; die Übungen zählen nicht",
      decimals: 2,
      cut: true,
      sources: [japro("§ 34 Abs. 2", "S. 20")],
    },
    // Neither ordinance knows Zusatzleistungen.
    additional: null,
    further: [
      {
        title: "Orientierungsprüfung",
        wording:
          "Ein Grundlagenfach und je eine Klausur in zwei Übungen für Anfänger: vorgesehen bis zum Ende des 2. Fachsemesters, spätestens bis zum Ende des 3. Fachsemesters. Ein nicht bestandener Teil lässt sich nur einmal und nur im folgenden Fachsemester wiederholen: Wer im 1. Fachsemester die Klausur im Grundlagenfach nicht besteht, muss eine bis zum Ende des 2. Fachsemesters bestehen. Urlaubssemester zählen nicht; Verlängerung auf Antrag möglich, wenn du die Verspätung nicht zu vertreten hast",
        sources: [studPro("§ 2 Abs. 1 und 2, § 3 Abs. 1, 2 und 4", "S. 1 f.")],
      },
      {
        title: "Zwischenprüfung",
        wording:
          "In jeder der drei Übungen für Anfänger beide Klausuren mitschreiben und im Schnitt 4 Punkte erreichen. Jeder Teil muss bis zum Ende des 4. Fachsemesters abgelegt sein; ein nicht bestandener lässt sich einmal wiederholen, spätestens bis zum Ende des 6. Fachsemesters. Urlaubssemester zählen nicht; Verlängerung auf Antrag möglich, wenn du die Verspätung nicht zu vertreten hast",
        sources: [studPro("§ 5 Abs. 2, § 6 Abs. 1, 3 und 4", "S. 3 f."), japro("§ 4", "S. 4")],
      },
      {
        title: "Übungen für Anfänger",
        wording:
          "Eine Klausur und eine Hausarbeit im selben Semester bestehen, die Semesterferien davor eingeschlossen. Vorher die Fallbesprechung zum Grundkurs I im Fach",
        sources: [studPro("§ 4 Abs. 1 und 4", "S. 2 f.")],
      },
      {
        title: "Übungen für Fortgeschrittene",
        wording:
          "Zugang mit der Übung für Anfänger aus einem früheren Semester, dem Teil der Zwischenprüfung und der Fallbesprechung zum Grundkurs II im selben Fach",
        sources: [studPro("§ 7", "S. 4")],
      },
      {
        title: "Schwerpunktstudium",
        wording:
          "Soll erst nach der bestandenen Zwischenprüfung beginnen und umfasst mindestens 16 Semesterwochenstunden. Die Wahl des Schwerpunktbereichs dem Prüfungsamt der Fakultät anzeigen",
        sources: [studPro("§ 10 Abs. 1 und 2, § 11 Abs. 2", "S. 5 f.")],
      },
      {
        title: "Universitätsprüfung",
        wording:
          "Zulassung beantragen bis 30. Juni für die Prüfung im Herbst, bis 15. Dezember für die im Frühjahr. Eine Studienarbeit muss bis 31. Juli zugeteilt sein für die mündliche Prüfung im Herbst, bis 15. Februar für die im Frühjahr; beantrage sie mindestens zwei Wochen davor. Ob Klausur oder Studienarbeit, legt der Schwerpunktbereich fest oder überlässt dir die Wahl; er kann Studienarbeiten auch früher zum letzten Mal ausgeben (4a: am 16. Juni 2027). Bei Krankheit gelten für den Rücktritt die Regeln der Staatsprüfung entsprechend; darüber entscheidet die Universität. Einsicht auf Antrag innerhalb von sechs Monaten",
        sources: [
          studPro("§ 15 Abs. 1, § 16 Abs. 2, § 17 Abs. 3 S. 3", "S. 9 f."),
          studPro("§ 21, § 23", "S. 12"),
          japro("§ 30", "S. 19"),
          focusNotice,
        ],
      },
      {
        title: "Zulassung zur Staatsprüfung",
        wording:
          "Drei Übungen für Fortgeschrittene, Grundlagenfach, Seminar, Schlüsselqualifikation, Fremdsprache und praktische Studienzeit, dazu die zwei Semester davor in Tübingen eingeschrieben. Über die Zulassung entscheidet das Landesjustizprüfungsamt. Der Antrag muss dort bis zum Ende der Meldefrist eingehen, einen späteren lehnt es ab. Die Frist steht in der Ausschreibung jeder Prüfung: 31. Oktober 2026 für das Frühjahr 2027, 30. April 2027 für den Herbst 2027. Wer sie beim nächsten Termin wiederholt, hat andere Fristen: nach der mündlichen Prüfung bis eine Woche nach Bekanntgabe des Ergebnisses, nach nicht bestandener schriftlicher Prüfung die Frist im Prüfungsbescheid",
        sources: [
          japro("§ 9 Abs. 1 und 2", "S. 9"),
          announcement("Abschnitt C Nr. 1", "S. 2"),
          ljpa("Terminübersicht Herbst 2027"),
        ],
      },
      {
        title: "Krankheit und Nachteilsausgleich in der Staatsprüfung",
        wording:
          "Krank: den Rücktritt unverzüglich schriftlich beim Landesjustizprüfungsamt beantragen, grundsätzlich mit dem Attest einer Ärztin oder eines Arztes nach § 14 Abs. 5 ÖGDG; eines von der behandelnden Ärztin oder dem behandelnden Arzt reicht nicht aus. Anträge auf Nachteilsausgleich brauchen ein solches Attest ebenfalls und sollen spätestens vier Wochen vor Beginn der schriftlichen Prüfung dort eingehen. Die Liste der Ärztinnen und Ärzte steht beim Landesgesundheitsamt",
        sources: [
          japro("§ 12 Abs. 1, § 13 Abs. 7", "S. 11 f."),
          announcement("Abschnitt D", "S. 3 f."),
          ljpa("Abschnitte 3 und 4"),
        ],
      },
      {
        title: "Freiversuch",
        wording:
          "Eine nicht bestandene Staatsprüfung gilt als nicht unternommen, wenn sie spätestens am Ende des 8. Semesters begann, das Studium nicht unterbrochen war und alle Prüfungsleistungen erbracht sind. Das gilt nur einmal; Urlaubssemester zählen meist mit",
        sources: [japro("§ 22 Abs. 1 und 2", "S. 16")],
      },
      {
        title: "Notenverbesserung",
        wording:
          "Wer ohne Unterbrechung studiert, die Staatsprüfung spätestens am Ende des 10. Semesters beginnt und sie beim ersten Mal besteht, kann sie einmal wiederholen, spätestens in der übernächsten Prüfung",
        sources: [japro("§ 23 Abs. 1", "S. 17")],
      },
      {
        title: "Bachelor of Laws (LL.B.)",
        wording:
          "Auf Antrag beim Prüfungsamt der Fakultät, auch ohne bestandene Staatsprüfung und auch für alle, die vor dem WS 2026/27 begonnen haben oder nicht mehr eingeschrieben sind. Voraussetzungen: deine erste Zulassung zur Staatsprüfung ist nach dem 31. März 2019 erteilt, oder das Landesjustizprüfungsamt bescheinigt dir, dass du ihre Voraussetzungen nach diesem Tag erfüllt hast; du hast eine Studienarbeit oder Seminarleistung in Tübingen bestanden und warst hier mindestens zwei Semester eingeschrieben. In die Note gehen die sechs Übungen mit je 10 % ein, Grundlagen und Praxis mit 15 %, die Studienarbeit oder Seminarleistung mit 25 %",
        sources: [llb("§§ 2, 3, § 4 Abs. 1, § 6 Abs. 1", "S. 345–347"), llbPage],
      },
    ],
  },
];
