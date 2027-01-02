/**
 * The state exams of a Staatsexamen (M1 to M3, Z1 to Z3) as the student's own entries show them: what each asks for before it, what
 * of that is ticked, the next day an application has to have arrived by, and the semester the university's ordinance names. Whether
 * somebody is admitted is the Landesprüfungsamt's decision, never this count's.
 */
import type { ModuleCode } from "../../moduleCode";
import type { IsoDate } from "../../time/isoDate";
import type { StudyData } from "../data";
import { isDone, stateOf } from "../plan/status";
import { semesterDates } from "../semester/calendar";
import { nextSemester, semesterOfDate } from "../semester/semesterName";
import { nthStudySemester, type StudyTimeline } from "../semester/studySemesters";
import { placement, trackRules } from "./track";
import type { ProgrammeCatalog } from "./types";

export interface StateExamStatus {
  module: ModuleCode;
  passed: boolean;
  /** What the application has to show, the exam before it first; `missing` is what the student hasn't ticked as done. */
  required: readonly ModuleCode[];
  missing: readonly ModuleCode[];
  /**
   * The day an application has to have arrived by: the printed one in the exam's planned semester, and once that semester is over
   * the next one. Absent once the student is registered or has passed, and for a repeat.
   */
  applyBy?: IsoDate;
  /**
   * After a failed attempt: the office itself summons to the next date, whatever semester the student plans it for (`summons`), or
   * both repeats are used up (`over`).
   */
  repeat?: "summons" | "over";
  /** The end of the last study semester the university's ordinance names, and whether only the application has to be in by then. */
  latest?: { date: IsoDate; applied: boolean; met: boolean };
}

/** Each state exam can be repeated twice (§ 20 Abs. 1 ÄApprO, §§ 38, 54, 78 ZApprO). */
const STATE_EXAM_ATTEMPTS = 3;

export function stateExams(
  data: Pick<StudyData, "catalog" | "calendar" | "profile" | "modules">,
  timeline: StudyTimeline,
  today: IsoDate,
): StateExamStatus[] {
  const { catalog, calendar, profile } = data;
  const rules = trackRules(catalog, profile.track);
  const passed = (code: ModuleCode) => {
    const state = stateOf(data.modules, code);
    return state !== undefined && isDone(state.status);
  };
  const result: StateExamStatus[] = [];
  let before: StateExamStatus | undefined;
  for (const rule of rules.stateExams ?? []) {
    const required = [
      ...(before ? [before.module] : []),
      ...rules.blocks.flatMap(({ id, pool }) =>
        rule.requires.includes(id) && (pool.kind === "modules" || pool.kind === "choose") ? pool.codes : [],
      ),
    ];
    const state = stateOf(data.modules, rule.module);
    const status = state?.status ?? "open";
    const attempt = state?.attempt ?? 1;
    const waiting = status === "open" || status === "planned";
    const repeat =
      status === "failed" && attempt >= STATE_EXAM_ATTEMPTS
        ? "over"
        : status === "failed" || (waiting && attempt > 1)
          ? "summons"
          : undefined;
    const day = waiting && !repeat ? applicationDay(rule.module, rule.applyBy) : undefined;
    // An exam can't be applied for on the day its predecessor is: a plan that lies behind leaves the later one without a day.
    const applyBy = day !== undefined && (before?.applyBy === undefined || before.applyBy < day) ? day : undefined;
    before = {
      module: rule.module,
      passed: passed(rule.module),
      required,
      missing: required.filter((code) => !passed(code)),
      ...(applyBy === undefined ? {} : { applyBy }),
      ...(repeat === undefined ? {} : { repeat }),
      ...(rule.latest === undefined
        ? {}
        : {
            latest: {
              date: nthStudySemester(profile, calendar, today, rule.latest.studySemester).end,
              applied: rule.latest.applied === true,
              met: passed(rule.module) || (rule.latest.applied === true && (!waiting || repeat !== undefined)),
            },
          }),
    };
    result.push(before);
  }
  return result;

  function applicationDay(code: ModuleCode, days: readonly string[]): IsoDate | undefined {
    const module = catalog.modules.find((m) => m.code === code);
    const planned =
      module && placement(catalog, timeline, module, stateOf(data.modules, code), profile.track)?.semester;
    if (!planned) return undefined;
    const dayIn = (name: string) => {
      const { start, end } = semesterDates(calendar, name);
      return [start.slice(0, 4), end.slice(0, 4)]
        .flatMap((year) => days.map((day) => `${year}-${day}`))
        .find((date) => start <= date && date <= end);
    };
    if (semesterDates(calendar, planned).end >= today) return dayIn(planned);
    const now = semesterOfDate(today);
    const inNow = dayIn(now);
    return inNow !== undefined && inNow >= today ? inNow : dayIn(nextSemester(now));
  }
}

/** Whether the degree has a Gesamtnote a Zielnote could be for: not with a Fachnote in Punkten, nor where the ordinance forms none. */
export function formsGesamtnote(catalog: Pick<ProgrammeCatalog, "composition" | "rules">): boolean {
  return (
    !catalog.composition?.parts.some((part) => part.scale) &&
    Object.values(catalog.rules).some((rules) => rules.grade.groups.length > 0 || rules.grade.parts !== undefined)
  );
}
