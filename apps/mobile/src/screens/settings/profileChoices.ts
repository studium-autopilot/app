import {
  compareSemesters, nextSemester, semesterOfDate, type Degree, type IsoDate, type Programme, type ProgrammeCatalog, type SemesterName, type TrackChoice,
} from "@studium-autopilot/core";
import { TRACK_OPEN } from "../../ui/labels";

/** The current winter semester (in a summer semester the one before): the default study start. */
export function defaultStudyStart(today: IsoDate): SemesterName {
  const current = semesterOfDate(today);
  return current.startsWith("WS") ? current : nextSemester(current, -1);
}

/**
 * Study starts to choose from: the last six years up to the coming semester, newest first, plus the chosen one if it lies
 * outside, so the menu still shows it.
 */
export function studyStartChoices(today: IsoDate, chosen: SemesterName | null = null): SemesterName[] {
  const latest = nextSemester(semesterOfDate(today), 1);
  const choices = Array.from({ length: 13 }, (_, i) => nextSemester(latest, -i));
  return chosen === null || choices.includes(chosen) ? choices : [...choices, chosen].sort((a, b) => compareSemesters(b, a));
}

/** The programme's Varianten and "noch offen"; none where it has a single Variante, which is chosen from the start. */
export function trackChoices(catalog: Pick<ProgrammeCatalog, "tracks">): { key: TrackChoice; label: string }[] {
  if (catalog.tracks.length < 2) return [];
  return [...catalog.tracks.map((t) => ({ key: t.id, label: t.name })), { key: "open", label: TRACK_OPEN }];
}

/**
 * Semesters to mark as Urlaubssemester: from the study start (without one, the current semester) to the coming one, plus any
 * already marked outside that range, so it can be unmarked.
 */
export function leaveChoices(studyStart: SemesterName | null, today: IsoDate, marked: readonly SemesterName[]): SemesterName[] {
  const latest = nextSemester(semesterOfDate(today), 1);
  const choices = new Set(marked);
  for (let name = studyStart ?? semesterOfDate(today); compareSemesters(name, latest) <= 0; name = nextSemester(name)) choices.add(name);
  return [...choices].sort(compareSemesters);
}

const DEGREE_LABEL: Readonly<Record<Degree, string>> = { bachelor: "Bachelor", master: "Master", teaching: "Lehramt", minor: "Nebenfach" };

/** The picker's groups, Bachelor · Master · Lehramt · Nebenfach, in the order the list has them. */
export function programmeGroups(programmes: readonly Programme[]): { degree: Degree; label: string; programmes: Programme[] }[] {
  const groups: { degree: Degree; label: string; programmes: Programme[] }[] = [];
  for (const programme of programmes) {
    const group = groups.find((g) => g.degree === programme.degree);
    if (group) group.programmes.push(programme);
    else groups.push({ degree: programme.degree, label: DEGREE_LABEL[programme.degree], programmes: [programme] });
  }
  return groups;
}

/**
 * Programme names as rows under their degree's tab: without the first word when every name of the tab starts with it ("M.Sc."
 * under Master, "Nebenfach" under Nebenfach), since the tab says it; kept where they differ (B.Ed. and M.Ed. under Lehramt) and
 * for a tab of one. Under Master every second name wrapped with it on a phone, and the step no longer fit the screen.
 */
export function rowNames(names: readonly string[]): string[] {
  const first = (name: string) => name.split(" ", 1)[0] ?? "";
  const shared = names.length > 1 && names.every((name) => name.includes(" ") && first(name) === first(names[0] ?? "")) ? first(names[0] ?? "") : null;
  return names.map((name) => (shared ? name.slice(shared.length + 1) : name));
}
