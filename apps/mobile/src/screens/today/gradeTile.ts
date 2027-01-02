import {
  moduleShortName,
  stateExams,
  studyTimeline,
  trackRules,
  type GradeScale,
  type IsoDate,
  type OverallGrade,
  type StudyData,
} from "@studium-autopilot/core";
import { averageGrade, count, freeGrade, joinParts, typedGrade } from "../../ui/text";

export interface GradeTile {
  /** The grade, or the state in words while there is none. */
  value: string;
  /** No grade yet: the value is words, set smaller than a number. */
  words: boolean;
  sub?: string;
}

/**
 * Heute's Gesamtnote tile. Without a grade yet (a first semester) it says so, "noch keine Note", instead of a lone "–" that left
 * a fifth of the tile row empty (Philip's iPad, 12.11.; Obsidian's tile said "noch keine Noten eingetragen"); under it the
 * passed modules still without their grade, else the target grade. The same on the iPad and the iPhone. On the points scale (a
 * Nebenfach Rechtswissenschaft on its own) "10,33 P.", the unit as short as the tile's number needs it. A degree with a Fachnote
 * in Punkten has none (`mixedScales`): the tile says so, and Studium's card says why.
 */
export function gradeTile(grade: OverallGrade, target: number | null, scale?: GradeScale): GradeTile {
  const points = scale?.kind === "points";
  const goal = target !== null ? `Zielnote ${scale ? typedGrade(target, scale) : freeGrade(target)}` : undefined;
  // The scale's decimals, as Studium's card shows them: a Gesamtnote kept to one decimal reads "1,8", not "1,80".
  const value = grade.grade === null ? null : `${averageGrade(grade.grade, scale?.decimals)}${points ? " P." : ""}`;
  if (value !== null) return { value, words: false, ...(goal ? { sub: goal } : {}) };
  const lacking = grade.missing.length ? count(grade.missing.length, "Note fehlt", "Noten fehlen") : undefined;
  // No Zielnote under it: without a Gesamtnote there is nothing it measures.
  if (grade.mixedScales || grade.none)
    return { value: "keine Gesamtnote", words: true, ...(lacking ? { sub: lacking } : {}) };
  // One of a Staatsexamen's exams is no Gesamtnote: each by its name.
  if (grade.partial) {
    const exams = grade.partial.map(
      (exam) => `${exam.name} ${scale ? typedGrade(exam.grade, scale) : freeGrade(exam.grade)}`,
    );
    return { value: "noch keine Gesamtnote", words: true, sub: joinParts(...exams, lacking) };
  }
  const missing = lacking ?? goal;
  return { value: "noch keine Note", words: true, ...(missing ? { sub: missing } : {}) };
}

/**
 * The tile beside the amount: the Gesamtnote, and for a Staatsexamen without one yet (or whose ordinance forms none) the next state
 * exam with the proofs ticked for it, which is what the semesters before it lead up to.
 */
export function standingTile(
  study: StudyData,
  grade: OverallGrade,
  target: number | null,
  today: IsoDate,
): GradeTile & { label: string } {
  const { catalog, calendar, profile } = study;
  const rules = trackRules(catalog, profile.track);
  if (rules.stateExams && grade.grade === null && grade.missing.length === 0) {
    const timeline = studyTimeline(profile, calendar, today, rules.regularStudySemesters);
    const next = stateExams(study, timeline, today).find((exam) => !exam.passed);
    if (next)
      return {
        label: `Nachweise ${moduleShortName(catalog, next.module)}`,
        value: `${next.required.length - next.missing.length} / ${next.required.length}`,
        words: false,
        sub: "App-Zählung",
      };
  }
  return { label: "Gesamtnote", ...gradeTile(grade, target, catalog.grades) };
}
