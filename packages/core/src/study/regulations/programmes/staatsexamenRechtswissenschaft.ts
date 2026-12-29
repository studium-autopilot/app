/**
 * The rules of the Staatsexamen Rechtswissenschaft (Erste juristische Prüfung) over the whole study, next to its catalog: the faculty's
 * StudPrO 2019 (Lesefassung of 16.12.2024) for the Orientierungsprüfung, Zwischenprüfung, Übungen and Schwerpunkt, the state's JAPrO for
 * the Staatsprüfung and the total grade. What only the Landesjustizprüfungsamt decides, the app says it decides.
 */
import { japro, studPro } from "../generalPartsJura";
import type { StudyRules } from "../types";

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
          "Ein Grundlagenfach und je eine Klausur in zwei Übungen für Anfänger: vorgesehen bis zum Ende des 2. Fachsemesters, spätestens bis zum Ende des 3. Fachsemesters. Urlaubssemester zählen nicht; Verlängerung auf Antrag möglich",
        sources: [studPro("§ 2 Abs. 1 und 2, § 3 Abs. 2 und 4", "S. 1 f.")],
      },
      {
        title: "Zwischenprüfung",
        wording:
          "In jeder der drei Übungen für Anfänger beide Klausuren mitschreiben und im Schnitt 4 Punkte erreichen: bis zum Ende des 4. Fachsemesters, mit Wiederholung spätestens bis zum Ende des 6. Fachsemesters. Urlaubssemester zählen nicht; Verlängerung auf Antrag möglich",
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
          "Zulassung beantragen bis 30. Juni für die Prüfung im Herbst, bis 15. Dezember für die im Frühjahr. Einsicht auf Antrag innerhalb von sechs Monaten",
        sources: [studPro("§ 17 Abs. 3 S. 3", "S. 10"), studPro("§ 23", "S. 12")],
      },
      {
        title: "Zulassung zur Staatsprüfung",
        wording:
          "Drei Übungen für Fortgeschrittene, Grundlagenfach, Seminar, Schlüsselqualifikation, Fremdsprache und praktische Studienzeit, dazu die zwei Semester davor in Tübingen eingeschrieben. Über die Zulassung entscheidet das Landesjustizprüfungsamt",
        sources: [japro("§ 9 Abs. 1 und 2", "S. 9")],
      },
      {
        title: "Freiversuch",
        wording:
          "Eine nicht bestandene Staatsprüfung gilt als nicht unternommen, wenn sie spätestens am Ende des 8. Semesters begann, das Studium nicht unterbrochen war und alle Prüfungsleistungen erbracht sind. Urlaubssemester zählen meist mit",
        sources: [japro("§ 22 Abs. 1 und 2", "S. 16")],
      },
      {
        title: "Notenverbesserung",
        wording:
          "Wer die Staatsprüfung beim ersten Mal spätestens am Ende des 10. Semesters bestanden hat, kann sie einmal wiederholen, spätestens in der übernächsten Prüfung",
        sources: [japro("§ 23 Abs. 1", "S. 17")],
      },
    ],
  },
];
