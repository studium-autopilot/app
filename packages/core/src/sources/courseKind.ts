/**
 * The kind of course a text names: Alma's course type ("Übung") or a course's title. "Tutorium" anywhere wins; otherwise the
 * first kind word: "Übung zur Vorlesung" is an exercise, "Vorlesung mit Übung" a lecture. Read where nothing better says the
 * kind: Alma's timetable without a course type, and the session sheet, which leaves out a title naming another kind than the
 * course's (Alma titles every group course "Übung zu …", also the ones their teachers run as Tutorien, `docs/central-data.md`).
 */
import type { CourseKind } from "../events/types";

const KIND_WORDS = /(übungsteil|uebungsteil|übung|uebung|exercise|seminar|kolloquium|colloquium|vorlesung|lecture)/i;

export function courseKindOf(text: string): CourseKind {
  if (/tutori/i.test(text)) return "tutorial";
  const word = KIND_WORDS.exec(text)?.[1]?.toLowerCase() ?? "";
  if (/übung|uebung|exercise/.test(word)) return "exercise";
  if (/vorlesung|lecture/.test(word)) return "lecture";
  if (/seminar|kolloquium|colloquium/.test(word)) return "seminar";
  return "other";
}
