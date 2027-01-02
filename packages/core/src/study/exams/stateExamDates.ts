/**
 * The dates of a Staatsexamen outside the university's own plans (M1 to M3, Z1 to Z3, the Praktisches Jahr), as the office that
 * sets them prints them: bundled in `data/state-exam-dates.json` with their source, never worked out here. A sitting belongs to the
 * semester its application falls in, which its days often don't (M2 is written in the first days of the next one). Each student
 * gets one sitting per exam, so nobody reads another year's.
 */
import bundled from "../../../data/state-exam-dates.json";
import type { EventCategory, StudyEvent } from "../../events/types";
import { addDays, type IsoDate } from "../../time/isoDate";
import type { StudyData } from "../data";
import { isDone, stateOf } from "../plan/status";
import { stateExams } from "../rules/stateExams";
import { deadlines } from "./deadlines";
import { visibleEvents, type EventData } from "./relevance";
import { placement, trackRules } from "../rules/track";
import { semesterOfDate, type SemesterName } from "../semester/semesterName";
import { studyTimeline } from "../semester/studySemesters";

interface DateRow {
  id: string;
  title: string;
  category: string;
  start: IsoDate;
  end?: IsoDate;
  startMinute?: number;
  endMinute?: number;
  estimated?: boolean;
  info?: string;
  url: string;
  source: string;
}

interface Sitting {
  semester: SemesterName;
  events: readonly DateRow[];
}

interface ExamDates {
  module: string;
  application?: { title: string; info: string; url: string };
  sittings: readonly Sitting[];
}

const DATES: Readonly<Record<string, readonly ExamDates[] | undefined>> = bundled.programmes;

const ID = "central:stateexam-";
const APPLICATION = "-antrag-";
/** As long as it is from one sitting to the next. */
const HALF_A_YEAR = 183;

/** One of these dates, whose source is the office that sets it and not the university. */
export const isStateExamDate = (event: Pick<StudyEvent, "id">): boolean => event.id.startsWith(ID);

export type StateExamData = Pick<StudyData, "catalog" | "calendar" | "profile" | "modules">;

/**
 * The oral parts still ahead, of which the office prints only the weeks: the student's own day comes with its summons. They are no
 * `Exam` (that has a day to count down to), but lists of exams name them beside it.
 */
export function oralExamWeeks(data: EventData, today: IsoDate): StudyEvent[] {
  return visibleEvents(data, today).filter(
    (event) =>
      isStateExamDate(event) &&
      event.category === "exam" &&
      event.end !== undefined &&
      event.end > event.start &&
      event.end >= today &&
      !isPassed(data, event.moduleCode),
  );
}

/**
 * The state exams the student still has to apply for, the nearest first: each as the event of its application's last day. One the
 * student ticked, or whose exam they say they are registered for, isn't among them, nor one years ahead of an exam without days.
 */
export function stateExamApplications(data: EventData, today: IsoDate): StudyEvent[] {
  const printed = visibleEvents(data, today).filter((event) => isStateExamDate(event) && event.category === "exam");
  const near = addDays(today, HALF_A_YEAR);
  return deadlines(data, today)
    .map(({ event }) => event)
    .filter((event) => isStateExamDate(event) && event.id.includes(APPLICATION))
    .filter(
      (event) =>
        event.start <= near ||
        printed.some((exam) => exam.moduleCode === event.moduleCode && exam.semester === event.semester),
    );
}

const isPassed = ({ modules }: Pick<EventData, "modules">, code: string | undefined): boolean => {
  const state = code === undefined ? undefined : stateOf(modules, code);
  return state !== undefined && isDone(state.status);
};

/** The student's state-exam and PJ dates as central events, with the day each open exam has to be applied for by. */
export function stateExamEvents(data: StateExamData, today: IsoDate): StudyEvent[] {
  const { catalog, calendar, profile, modules } = data;
  const exams = DATES[catalog.id];
  if (!exams) return [];
  const timeline = studyTimeline(profile, calendar, today, trackRules(catalog, profile.track).regularStudySemesters);
  const statuses = new Map(stateExams(data, timeline, today).map((exam) => [exam.module, exam]));
  return exams.flatMap(({ module, application, sittings }) => {
    const event = (
      semester: SemesterName,
      { url, source, estimated = false, category, ...row }: DateRow,
    ): StudyEvent => ({
      ...row,
      id: `${ID}${row.id}`,
      source: "central",
      category: category as EventCategory,
      moduleCode: module,
      semester,
      topic: "required",
      optional: false,
      estimated,
      resit: false,
      interimTest: false,
      cancelled: false,
      sourceUrl: url,
      sourceText: source,
      checkedOn: bundled.checkedOn,
    });
    const { applyBy, repeat } = statuses.get(module) ?? {};
    const facts = catalog.modules.find((m) => m.code === module);
    const state = stateOf(modules, module);
    const planned = facts && placement(catalog, timeline, facts, state, profile.track)?.semester;
    const at = (semester: SemesterName | null | undefined) => sittings.find((s) => s.semester === semester);
    const ahead = (one: Sitting | undefined) =>
      one?.events.some((row) => (row.end ?? row.start) >= today) ? one : undefined;
    const own = at(planned);
    // Registered or summoned to a repeat, the next one there is, whatever semester the plan names. Else the planned semester's while
    // any of it lies ahead, then what the next application is for.
    const next = repeat === "summons" || state?.status === "registered" || state?.status === "running";
    const sitting =
      application === undefined || (state && isDone(state.status))
        ? own
        : repeat === "over"
          ? undefined
          : next
            ? sittings.find(ahead)
            : (ahead(own) ?? ahead(at(applyBy && semesterOfDate(applyBy))));
    return [
      ...(application && applyBy !== undefined
        ? [
            event(semesterOfDate(applyBy), {
              id: `${module.toLowerCase()}${APPLICATION}${applyBy}`,
              title: application.title,
              category: "deadline",
              start: applyBy,
              info: application.info,
              url: application.url,
              source: "Approbationsordnung",
            }),
          ]
        : []),
      ...(sitting?.events.map((row) => event(sitting.semester, row)) ?? []),
    ];
  });
}
