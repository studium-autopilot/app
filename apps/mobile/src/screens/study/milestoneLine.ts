/** What a milestone's line says: what it waits for or that it's done, until when, and where the regulations set it. */
import {
  milestoneDeadline,
  type AmountUnit,
  type IsoDate,
  type OrientationKind,
  type OrientationStatus,
  type StudyProgress,
} from "@studium-autopilot/core";
import { completeText, fullDate, joinParts, ORIENTATION_LABEL } from "../../ui/text";
import { monthsText, ruleBasis } from "../model/rules";
import type { DayMilestone } from "./milestoneDays";

/** What a milestone is waiting for, or that it's done ("bis 30.09.2028", "gewählt"), and where the regulations set it. */
export function milestoneMeta(
  milestone: DayMilestone,
  orientation: OrientationKind = "orientationExam",
  unit: AmountUnit = "ects",
): string {
  const date = `${milestone.estimated ? "voraussichtlich " : ""}${fullDate(milestone.date)}`;
  const when = (() => {
    switch (milestone.kind) {
      case "chooseTrack":
        return milestone.done ? "gewählt" : `bis ${date}`;
      case "orientation":
      case "furtherDeadline":
        return milestone.done ? ORIENTATION_LABEL[orientation].done : `bis ${date}`;
      case "abroadApplication":
      case "thesisAllocation":
        return milestone.done ? "erledigt" : monthsText(milestone.months ?? [], milestone.date);
      case "studyAbroad":
        return "empfohlen in diesem Semester";
      case "thesis":
        return milestone.done ? "bestanden" : `ab ${date}`;
      case "degree":
        return milestone.done ? completeText(unit) : date;
      case "allExams":
        return milestone.done ? completeText(unit) : `bis ${date}`;
      case "stateExamApplication":
        return `bis ${date}`;
      case "stateExamLatest":
        return milestone.done ? "erledigt" : `spätestens ${date}`;
    }
  })();
  const rules = milestone.rules ?? (milestone.rule ? [milestone.rule] : []);
  const bases = [...new Set(rules.map(ruleBasis).filter((basis): basis is string => Boolean(basis)))];
  return joinParts(when, ...bases);
}

/**
 * The Orientierungsprüfung a milestone stands for: its own part's in a degree made of parts, or only the merged parts' combined
 * status when `onePerDay` merged same-day milestones (never lumping in an unrelated third part), else the track's.
 */
export function milestoneOrientation(
  progress: StudyProgress,
  milestone: DayMilestone,
): OrientationStatus | null | undefined {
  if (milestone.parts && milestone.parts.length > 0) {
    const own = milestone.parts
      .map((index) => progress.ects.parts?.[index]?.orientation)
      .filter((one): one is OrientationStatus => one !== null && one !== undefined);
    if (own.length === 0) return null;
    if (own.length === 1) return own[0];
    const kind: OrientationKind = own.every((one) => one.kind === "orientationExam")
      ? "orientationExam"
      : "moduleDeadline";
    return {
      kind,
      ects: own.reduce((sum, one) => sum + one.ects, 0),
      required: own.reduce((sum, one) => sum + one.required, 0),
      passed: [...new Set(own.flatMap((one) => one.passed))],
      met: own.every((one) => one.met),
      deadline: own[0]!.deadline,
      resitGraceUntil: own[0]!.resitGraceUntil,
    };
  }
  return milestoneDeadline(progress.ects, milestone);
}

/**
 * `milestoneMeta` with the milestone's own kind of Orientierungsprüfung: met Fristmodule are "erfüllt", never "bestanden". Where
 * the ordinance names an earlier semester too, that one first while it lies ahead, and the last day said to be the last, unless it hangs on when a part was failed (`assumed`).
 */
export function milestoneLine(
  progress: StudyProgress,
  milestone: DayMilestone,
  today: IsoDate,
  unit: AmountUnit = "ects",
): string {
  const exam = milestoneOrientation(progress, milestone);
  const meta = milestoneMeta(milestone, exam?.kind, unit);
  if (!exam || exam.met || exam.due === undefined) return meta;
  const { due, last } = ORIENTATION_LABEL[exam.kind];
  const until = exam.assumed
    ? `Wiederholung nur im Fachsemester nach dem Fehlversuch, längstens ${meta}`
    : `${last} ${meta}`;
  return joinParts(dueAhead(exam, today) && `${due} bis ${fullDate(exam.due)}`, until);
}

/** Whether the semester the ordinance names before the last one still lies ahead of an exam that isn't passed. */
export function dueAhead(exam: OrientationStatus, today: IsoDate): exam is OrientationStatus & { due: IsoDate } {
  return !exam.met && exam.due !== undefined && exam.due >= today && exam.due < exam.deadline;
}
