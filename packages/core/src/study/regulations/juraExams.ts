/**
 * What law's two exams ask for and what stops a Freiversuch, in the ordinances' own terms and each with its place there: the
 * faculty's StudPrO for the Schwerpunkt and its Universitätsprüfung, the state's JAPrO for the Staatsprüfung. The app puts the
 * student's own area, semesters and days beside them (`focusArea`, `attemptLimits`).
 */
import { announcement, japro, ljpa, studPro } from "./generalPartsJura";
import type { RuleSource, Sourced } from "./types";

export interface RuleText extends Sourced {
  wording: string;
}

const rule = (wording: string, ...sources: RuleSource[]): RuleText => ({ wording, sources });

export const FOCUS_RULES = {
  choice: rule(
    "Zeig deine Wahl dem Prüfungsamt der Fakultät an, einen Wechsel auch. Wechseln kannst du, bis du dort die Zulassung zum schriftlichen Teil beantragst",
    studPro("§ 10 Abs. 2", "S. 5"),
  ),
  /** The app names the number with the area's own compulsory courses. */
  minimum: rule("Mindestens 16 SWS einschließlich der Pflichtfächer", studPro("§ 11 Abs. 2", "S. 6")),
  admission: rule(
    "Für die Klausur und den mündlichen Teil ist die Zwischenprüfung bestanden, und der Belegbogen zeigt die Lehrveranstaltungen. Über die Zulassung entscheidet das Prüfungsamt der Fakultät",
    studPro("§ 12 Abs. 1, § 17 Abs. 2, 4 und 5", "S. 6, 10"),
  ),
  exam: rule("Klausur: fünf Stunden, nur über die Pflichtfächer", studPro("§ 18 Abs. 1 und 2", "S. 11")),
  paper: rule(
    "Studienarbeit: sechs Wochen, höchstens 60.000 Zeichen mit Fußnoten. Du kannst sie schon während des Schwerpunktstudiums schreiben und meldest dich danach gesondert zur mündlichen Prüfung an",
    studPro("§ 16 Abs. 1, § 17 Abs. 1", "S. 9 f."),
  ),
  either: rule(
    "Du wählst zwischen Klausur und Studienarbeit. Mit der Zulassung liegt die Wahl fest",
    studPro("§ 15 Abs. 1", "S. 9"),
  ),
  formChange: rule(
    "Die Fakultät kann die Form mit sechs Monaten Vorlauf ändern; sie steht auf der Seite des Schwerpunktbereichs",
    studPro("§ 15 Abs. 2", "S. 9"),
  ),
  oral: rule(
    "Etwa 15 Minuten über alle Prüfungsfächer des Schwerpunktbereichs. Dafür muss der schriftliche Teil besser als mangelhaft sein",
    studPro("§ 19 Abs. 1, 3 und 5", "S. 11"),
  ),
  result: rule(
    "Der schriftliche Teil zählt dreifach, der mündliche zweifach. Wer nicht besteht, kann die Prüfung einmal wiederholen",
    studPro("§ 20 Abs. 3 und 6", "S. 12"),
  ),
  deadline: rule(
    "Jedes Jahr bis 30. Juni für die Prüfung im Herbst und bis 15. Dezember für die im Frühjahr",
    studPro("§ 17 Abs. 3 S. 3", "S. 10"),
  ),
  paperDeadline: rule(
    "Die Studienarbeit muss bis 31. Juli zugeteilt sein für die mündliche Prüfung im Herbst, bis 15. Februar für die im Frühjahr",
    studPro("§ 16 Abs. 2", "S. 9 f."),
  ),
  paperApply: rule(
    "Beantrage die Studienarbeit mindestens zwei Wochen vor dem letzten Tag der Zuteilung bei der Person, die das Thema stellt, und gleichzeitig beim Prüfungsamt der Fakultät die Zulassung zum schriftlichen Teil",
    studPro("§ 16 Abs. 2", "S. 9 f."),
  ),
} as const;

export const FREE_ATTEMPT_RULES = {
  what: rule(
    "Bestehst du die Staatsprüfung im Freiversuch nicht, gilt sie als nicht unternommen. Das geht nur einmal",
    japro("§ 22 Abs. 1", "S. 16"),
  ),
  conditions: [
    rule(
      "Du nimmst spätestens an der Prüfung teil, die am Ende des 8. Semesters beginnt",
      japro("§ 22 Abs. 1", "S. 16"),
    ),
    rule(
      "Du hast ohne Unterbrechung Jura studiert. Ein Wechsel des Studiengangs oder eine Exmatrikulation unterbricht, es sei denn, vom ersten Jurasemester bis zur Prüfung sind es trotzdem nur acht Semester",
      japro("§ 22 Abs. 1", "S. 16"),
      ljpa("Freiversuch und Notenverbesserung, B 2"),
    ),
    rule("Du schreibst alle Klausuren und legst jede Prüfungsleistung ab", japro("§ 22 Abs. 1", "S. 16")),
    rule(
      "Es zählt jedes Semester, in dem du in Deutschland für Jura eingeschrieben warst, auch an einer anderen Universität und grundsätzlich auch im Urlaub",
      ljpa("Freiversuch und Notenverbesserung, B 3"),
    ),
  ],
  /** § 22 Abs. 2 Nr. 1 to 7, complete: the office takes no further reason. */
  uncounted: [
    "Längere schwere Krankheit oder ein anderer zwingender Grund, mit Beurlaubung und dem geforderten Attest oder Nachweis",
    "Mutterschutz oder Elternzeit",
    "Bis zu drei Semester Jurastudium im Ausland, dafür beurlaubt, in der Regel mit mindestens acht SWS und je Semester einem Leistungsnachweis im ausländischen Recht, sofern du dir dort nichts für den Schwerpunkt anerkennen lässt",
    "Ein Semester für eine abgeschlossene fremdsprachige Rechtsausbildung von mindestens 16 SWS",
    "Ein Semester für einen internationalen, fremdsprachigen Moot Court, der das Studium stark eingeschränkt hat",
    "Bis zu zwei Semester für mindestens ein Jahr als gewähltes Mitglied in einem Gremium der Hochschule",
    "Bis zu zwei Semester für erhebliche Verzögerungen durch eine Schwerbehinderung",
  ].map((wording, index) => rule(wording, japro(`§ 22 Abs. 2 Nr. ${index + 1}`, "S. 16 f."))),
  uncountedMost: rule(
    "Bis auf Krankheit, zwingenden Grund, Mutterschutz und Elternzeit bleiben zusammen höchstens vier Semester außer Betracht. Darüber entscheidet das Landesjustizprüfungsamt",
    japro("§ 22 Abs. 2 S. 2", "S. 17"),
  ),
  pandemic: rule(
    "SS 2020 bis SS 2021 zählen nicht mit, bei einem Studienbeginn vom WS 2020/21 bis WS 2021/22 auch das WS 2021/22 nicht",
    japro("§ 67 Abs. 3", "S. 39"),
  ),
  improvement: rule(
    "Bestehst du die Staatsprüfung nach ununterbrochenem Studium beim ersten Mal in Baden-Württemberg, spätestens in der Prüfung am Ende des 10. Semesters, kannst du sie für eine bessere Note einmal wiederholen, spätestens in der übernächsten Prüfung. Die Semester zählen wie beim Freiversuch",
    japro("§ 23 Abs. 1", "S. 17"),
  ),
  traineeship: rule(
    "Der schriftliche Teil muss abgeschlossen sein, bevor du das Referendariat beginnst",
    japro("§ 23 Abs. 1", "S. 17"),
  ),
  deadline: rule(
    "Die Meldefrist endet mehrere Monate vor der Prüfung, zuletzt am 31. Oktober für das Frühjahr und am 30. April für den Herbst. Der genaue Tag steht in der Ausschreibung des Landesjustizprüfungsamts",
    announcement("Abschnitt C Nr. 1", "S. 2"),
  ),
} as const;
