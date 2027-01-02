/**
 * What Prüfungen says from the general part (Obsidian's "Regeln" card): the line a period card carries (what to do when ill
 * before its exams, when the inspection comes after them) and the folded groups at the end, each line with its paragraphs. Pure;
 * every number comes from the programme's `ExamProcedure`, every source from its rule.
 */
import {
  generalPart,
  orientationRuleOf,
  rulesUnder,
  type ExamProcedure,
  type ModuleCode,
  type PartProcedure,
  type ProgrammeCatalog,
} from "@studium-autopilot/core";
import { count, grade, joinParts } from "../../ui/text";
import { moduleShort } from "../model/moduleNames";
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
  if (!certificate) return line(illness.wording ?? "Krank: unverzüglich zurücktreten, mit ärztlichem Attest", illness);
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
  const entries = procedures.flatMap(({ procedure, parts }) => {
    // The exams' own rules: a module of another programme is withdrawn from as its home says (`importedExams`).
    const own = used.flatMap((p) => (p?.id === procedure.id ? [lineOf(p)] : []));
    const distinct = new Map(own.map((line) => [line && `${line.text} ${line.sources}`, line]));
    return [...distinct.values()].map((line) => ({ parts, line }));
  });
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
  const lines: RuleLine[] =
    retake.maxAttempts === null
      ? []
      : [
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

/** "schriftliche Prüfungen bis 1 Werktag vorher, mündliche bis 6 Werktage vorher, Samstage zählen nicht". */
function withdrawalText(withdrawal: ExamProcedure["withdrawal"]): string | null {
  const saturday = withdrawal.saturdayCounts ? "" : ", Samstage zählen nicht";
  const oral = withdrawal.oralWorkingDays === null ? "" : `, mündliche bis ${before(withdrawal.oralWorkingDays)}`;
  const written = withdrawal.writtenWorkingDays;
  return written === null ? null : `schriftliche Prüfungen bis ${before(written)}${oral}${saturday}`;
}

/**
 * The last day to withdraw without a reason. Where it isn't certain (the B.Ed., or only its oral exams) the line says so with the
 * ordinance's word, and that the university's website names later days only where an office the exams belong to does.
 */
function withdrawalLines(withdrawal: ExamProcedure["withdrawal"]): RuleLine[] {
  const { oralWorkingDays, saturdayCounts, unconfirmed, oralUnconfirmed, wording } = withdrawal;
  if (wording) return [line(wording, withdrawal)];
  const days = withdrawalText(withdrawal);
  if (days === null) return [];
  const saturday = saturdayCounts ? "" : ", Samstage zählen nicht";
  const doubt = withdrawal.sources.some((source) => source.kind !== "ordinance")
    ? "Die Uni nennt auf ihrer Website spätere Fristen. Frag dein Prüfungsamt, welche für dich gilt"
    : "Frag dein Prüfungsamt, ob das für dich gilt";
  const unsure = (exams: string, until: string) =>
    line(`${exams}: Der letzte Tag ist nicht sicher. Die Ordnung sagt: ${until}. ${doubt}`, null, withdrawal);
  if (unconfirmed) return [unsure("Ohne Grund abmelden", days)];
  if (oralUnconfirmed && oralWorkingDays !== null)
    return [
      line(`Ohne Grund abmelden: ${withdrawalText({ ...withdrawal, oralWorkingDays: null })}`, withdrawal),
      unsure("Ohne Grund von mündlichen Prüfungen abmelden", `bis ${before(oralWorkingDays)}${saturday}`),
    ];
  return [line(`Ohne Grund abmelden: ${days}`, withdrawal)];
}

/** The study semester the Orientierungsprüfung made of these modules has to be passed in, the same in every track. */
const passedBy = (catalog: ProgrammeCatalog, [code]: readonly ModuleCode[]) =>
  code === undefined
    ? undefined
    : Object.values(catalog.rules).flatMap((rules) => orientationRuleOf(rules, code) ?? [])[0]?.deadlineStudySemester;

/** The exams the ordinance sets apart from its general part, by name, for the groups they belong to (`moduleProcedureOf`). */
function exceptionLines(catalog: ProgrammeCatalog, procedure: ExamProcedure) {
  const names = (codes: readonly ModuleCode[]) => codes.map((code) => moduleShort(catalog, code)).join(", ");
  const rules = rulesUnder(catalog, procedure);
  const imported = rules.flatMap(({ importedExams: exams }) => {
    const home = exams && generalPart(exams.procedure);
    const freely = home && withdrawalText(home.withdrawal);
    if (!freely) return [];
    const text = `Module anderer Studiengänge (${names(exams.modules)}) nach deren Ordnung, der ${home.name}: ${freely}`;
    return [line(text, exams, merged(exams, home.withdrawal))];
  });
  const orientation = rules.flatMap(({ orientationRetake: retake }) => {
    if (!retake) return [];
    const exams = `Orientierungsprüfung (${names(retake.modules)})`;
    const last = passedBy(catalog, retake.modules);
    const end = last === undefined ? null : `bis zum Ende des ${last}. Fachsemesters`;
    if (retake.wording !== undefined) {
      const passed = end === null ? "" : `. Bestanden sein muss die Orientierungsprüfung ${end}`;
      return [line(`${exams}: ${retake.wording}${passed}`, retake)];
    }
    const [first] = retake.withinSemesters;
    if (first === undefined) return [];
    const most = retake.maxAttempts;
    const attempts = most === null ? "" : `höchstens ${count(most, "Versuch", "Versuche")}, `;
    const until = end === null ? "" : ` und ${end}`;
    return [
      line(`${exams}: ${attempts}die Wiederholung spätestens ${inSemester(first)} nach der Prüfung${until}`, retake),
    ];
  });
  return { imported, orientation };
}

/** The folded "Regeln": registration and withdrawal, retakes, passing, inspection, Nachteilsausgleich. */
export function examRuleGroups(procedure: ExamProcedure, catalog: ProgrammeCatalog): RuleGroup[] {
  const { withdrawal, noShow, passing, reconsideration, disadvantage } = procedure;
  const { imported, orientation } = exceptionLines(catalog, procedure);
  const groups: RuleGroup[] = [
    {
      title: "Abmelden und Rücktritt",
      lines: [
        ...withdrawalLines(withdrawal),
        illnessLine(procedure),
        line(
          noShow.wording ?? `Nicht erschienen ohne Abmeldung oder Rücktritt, oder getäuscht: ${failedGrade(procedure)}`,
          noShow,
        ),
        ...imported,
      ],
    },
    { title: "Wiederholen", lines: [...retakeLines(procedure), ...orientation] },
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
          disadvantage.wording ??
            (disadvantage.weeksBefore === null
              ? "Auf Antrag beim Prüfungsausschuss"
              : `Antrag bis ${count(disadvantage.weeksBefore, "Woche", "Wochen")} vor der Prüfung`),
          disadvantage,
        ),
      ],
    });
  }
  return groups;
}
