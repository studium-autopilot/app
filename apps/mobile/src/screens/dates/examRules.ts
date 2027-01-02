/**
 * What Prüfungen says from the general part (Obsidian's "Regeln" card): the line a period card carries (what to do when ill
 * before its exams, when the inspection comes after them) and the folded groups at the end, each line with its paragraphs. Pure;
 * every number comes from the programme's `ExamProcedure`, every source from its rule.
 */
import type { ExamProcedure, PartProcedure } from "@studium-autopilot/core";
import { count, grade, joinParts } from "../../ui/text";
import { mergedRules as merged, ruleLine as line, type RuleGroup, type RuleLine } from "../model/rules";

/** "innerhalb von 3 Werktagen" (dative); `before`: "6 Werktage vorher". */
const days = (n: number) => count(n, "Werktag", "Werktagen");
const before = (n: number) => `${count(n, "Werktag", "Werktage")} vorher`;
/**
 * Before a period's exams: "Krank: sofort zurücktreten, Attest innerhalb von 3 Werktagen" where a department gives working days,
 * "… Attest bis zum 3. Tag nach der Prüfung" where it gives calendar days (its basis then; it cites the ordinance's paragraph as
 * well), else the ordinance's "unverzüglich, mit ärztlichem Attest".
 */
export function illnessLine(procedure: ExamProcedure): RuleLine {
  const { illness } = procedure;
  const { certificate } = illness;
  if (!certificate) return line("Krank: unverzüglich zurücktreten, mit ärztlichem Attest", illness);
  const due =
    "calendarDays" in certificate
      ? `bis zum ${certificate.calendarDays}. Tag nach der Prüfung`
      : `innerhalb von ${days(certificate.workingDays)}`;
  return line(`Krank: sofort zurücktreten, Attest ${due}`, certificate, merged(illness, certificate));
}

/** After them: "Einsicht in der Regel innerhalb von 4 Wochen nach dem Ergebnis"; null where the ordinance sets no time. */
export function inspectionLine(procedure: ExamProcedure): RuleLine | null {
  const weeks = procedure.inspection.withinWeeks;
  return weeks === null
    ? null
    : line(
        `Einsicht in der Regel innerhalb von ${count(weeks, "Woche", "Wochen")} nach dem Ergebnis`,
        procedure.inspection,
      );
}

/**
 * A period's line for exams that follow different general parts (a degree made of parts): one line where they say the same, its
 * bases together ("laut § 22 KRPO 2021 und § 25 AT …"), else one per general part led by its parts' names ("Anglistik · Krank:
 * …"); a part whose rules say nothing there is named by the others' lines, never covered by them.
 */
export function partRuleLines(
  procedures: readonly PartProcedure[],
  used: readonly (ExamProcedure | null)[],
  lineOf: (procedure: ExamProcedure) => RuleLine | null,
): RuleLine[] {
  const ids = new Set(used.flatMap((procedure) => (procedure ? [procedure.id] : [])));
  const entries = procedures
    .filter((entry) => ids.has(entry.procedure.id))
    .map((entry) => ({ parts: entry.parts, line: lineOf(entry.procedure) }));
  const lines = entries.flatMap((entry) => (entry.line ? [{ ...entry, line: entry.line }] : []));
  const [first] = lines;
  if (!first) return [];
  if (lines.length === entries.length && lines.every((entry) => entry.line.text === first.line.text)) {
    return [
      {
        text: first.line.text,
        basis: together(lines.map((entry) => entry.line.basis)),
        sources: joinParts(...new Set(lines.map((entry) => entry.line.sources))),
      },
    ];
  }
  return lines.map(({ parts, line: own }) => ({ ...own, text: joinParts(parts.join(", "), own.text) }));
}

/** "laut A und B" from "laut A" and "laut B"; bases of another kind ("geschätzt") side by side. */
function together(bases: readonly (string | null)[]): string | null {
  const distinct = [...new Set(bases.filter((basis): basis is string => basis !== null))];
  if (distinct.length < 2) return distinct[0] ?? null;
  if (!distinct.every((basis) => basis.startsWith("laut "))) return joinParts(...distinct);
  return `laut ${distinct.map((basis) => basis.slice("laut ".length)).join(" und ")}`;
}

/** "im 2. Semester"; the first one after is "im Semester" ("im Semester nach dem vorangegangenen Fehlversuch"). */
const inSemester = (n: number) => (n === 1 ? "im Semester" : `im ${n}. Semester`);

/** The grade a missed exam or retake gets: 5,0, or 0 Punkte on the points scale ("nicht ausreichend (0 Punkte)"). */
const failedGrade = (procedure: ExamProcedure) => ("passedFrom" in procedure.passing ? "0 Punkte" : "5,0");

/** The retakes as the ordinance counts them: per retake after the exam (Rahmenordnungen), or all from the first failure (Lehramt). */
function retakeLines(procedure: ExamProcedure): RuleLine[] {
  const { retake } = procedure;
  const failed = failedGrade(procedure);
  const [first, ...rest] = retake.withinSemesters;
  const lines: RuleLine[] = [
    line(
      `Höchstens ${count(retake.maxAttempts, "Versuch", "Versuche")}; bestandene Prüfungen ${retake.passedRepeatable ? "können" : "können nicht"} wiederholt werden`,
      retake,
    ),
  ];
  if (retake.wording !== undefined) {
    lines.push(line(retake.wording, retake));
  } else if (first !== undefined && rest.length === 0) {
    lines.push(line(`Die Wiederholung spätestens ${inSemester(first)} nach der Prüfung, sonst ${failed}`, retake));
  } else if (first !== undefined && retake.fromPrevious) {
    lines.push(
      line(
        `Jede Wiederholung spätestens ${inSemester(first)} nach dem vorangegangenen Fehlversuch, sonst ${failed}`,
        retake,
      ),
    );
  } else if (first !== undefined && rest.every((within) => within === first)) {
    lines.push(
      line(`Wiederholungen spätestens ${inSemester(first)} nach dem ersten Fehlversuch, sonst ${failed}`, retake),
    );
  } else if (first !== undefined) {
    const later = rest.map((within, index) => `die ${index + 2}. im ${within}.`).join(", ");
    lines.push(
      line(`1. Wiederholung spätestens ${inSemester(first)} nach der Prüfung, ${later}; sonst ${failed}`, retake),
    );
  }
  if (retake.graceWeeks !== null) {
    const weeks = count(retake.graceWeeks, "Woche", "Wochen");
    lines.push(
      line(
        `Eine Wiederholung in den ersten ${weeks} des nächsten Semesters zählt für die Fristen der Orientierungsprüfung und des Studiums noch zum Semester davor`,
        retake,
      ),
    );
  }
  return lines;
}

/**
 * The last day to withdraw without a reason. Where it isn't certain (the B.Ed., or only its oral exams) the line says so with the
 * ordinance's word, and that the university's website names later days only where an office the exams belong to does.
 */
function withdrawalLines(withdrawal: ExamProcedure["withdrawal"]): RuleLine[] {
  const { writtenWorkingDays, oralWorkingDays, saturdayCounts, unconfirmed, oralUnconfirmed } = withdrawal;
  const saturday = saturdayCounts ? "" : ", Samstage zählen nicht";
  const written = `schriftliche Prüfungen bis ${before(writtenWorkingDays)}`;
  const oral = oralWorkingDays === null ? "" : `, mündliche bis ${before(oralWorkingDays)}`;
  const doubt = withdrawal.sources.some((source) => source.kind !== "ordinance")
    ? "Die Uni nennt auf ihrer Website spätere Fristen. Frag dein Prüfungsamt, welche für dich gilt"
    : "Frag dein Prüfungsamt, ob das für dich gilt";
  const unsure = (exams: string, until: string) =>
    line(
      `${exams}: Der letzte Tag ist nicht sicher. Die Ordnung sagt: ${until}${saturday}. ${doubt}`,
      null,
      withdrawal,
    );
  if (unconfirmed) return [unsure("Ohne Grund abmelden", written + oral)];
  if (oralUnconfirmed && oralWorkingDays !== null)
    return [
      line(`Ohne Grund abmelden: ${written}${saturday}`, withdrawal),
      unsure("Ohne Grund von mündlichen Prüfungen abmelden", `bis ${before(oralWorkingDays)}`),
    ];
  return [line(`Ohne Grund abmelden: ${written}${oral}${saturday}`, withdrawal)];
}

/** The folded "Regeln": registration and withdrawal, retakes, passing, inspection, Nachteilsausgleich. */
export function examRuleGroups(procedure: ExamProcedure): RuleGroup[] {
  const { withdrawal, noShow, passing, reconsideration, disadvantage } = procedure;
  const groups: RuleGroup[] = [
    {
      title: "Abmelden und Rücktritt",
      lines: [
        ...withdrawalLines(withdrawal),
        illnessLine(procedure),
        line(`Nicht erschienen ohne Abmeldung oder Rücktritt, oder getäuscht: ${failedGrade(procedure)}`, noShow),
      ],
    },
    { title: "Wiederholen", lines: retakeLines(procedure) },
    {
      title: "Bestehen",
      lines: [
        line(
          `${"passedFrom" in passing ? `Bestanden ab ${count(passing.passedFrom, "Punkt", "Punkten")}` : `Bestanden bis ${grade(passing.passedUpTo)}`}; Schnitte mit ${count(passing.averageDecimals, "Nachkommastelle", "Nachkommastellen")}, ${passing.averageCut ? "abgeschnitten" : "gerundet"}`,
          passing,
        ),
      ],
    },
  ];
  const inspect = inspectionLine(procedure);
  if (inspect || reconsideration) {
    groups.push({
      title: "Einsicht und Überdenkung",
      lines: [
        ...(inspect ? [inspect] : []),
        ...(reconsideration ? [line("Die Überdenkung der Bewertung kann beantragt werden", reconsideration)] : []),
      ],
    });
  }
  if (disadvantage) {
    groups.push({
      title: "Nachteilsausgleich",
      lines: [
        line(
          disadvantage.weeksBefore === null
            ? "Auf Antrag beim Prüfungsausschuss"
            : `Antrag bis ${count(disadvantage.weeksBefore, "Woche", "Wochen")} vor der Prüfung`,
          disadvantage,
        ),
      ],
    });
  }
  return groups;
}
