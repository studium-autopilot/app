/**
 * What the student's Notion holds, from what the screens show: this semester's lessons and everything ahead, the dates by the
 * same rules as Termine (`agentDates`), the to-dos, and the modules these belong to or that the student has a status for. Never a
 * grade, a note, a mail, a card or a document. ILIAS titles lose a course's password here, as on every way out of the app.
 */
import {
  addDays,
  agentDates,
  agentModules,
  courseKindOf,
  entriesBetween,
  roomName,
  semesterBounds,
  semesterOfDate,
  toBerlin,
  withoutPassword,
  type AgentDate,
  type CourseKind,
  type StudyEvent,
  type TimetableEntry,
} from "@studium-autopilot/core";
import type { EntryKind, EntryRow, ModuleRow, StudyRows } from "@studium-autopilot/notion";
import { groupLabel } from "../../screens/dates/groups";
import { eventPills, eventTitle, registrationTitle } from "../../screens/model/events";
import type { AppSnapshot } from "../../state/store";
import {
  COURSE_KIND_LABEL,
  joinParts,
  MODULE_STATUS_LABEL,
  shortDate,
  time,
  timeRange,
  unofficialLabel,
} from "../../ui/text";

/** A registration window's row beside the date's own (a talk and "Anmeldung bis …" share one event). */
const WINDOW = "#anmeldung";
/** The event a calendar row's tick belongs to. */
export const eventIdOf = (rowId: string): string => (rowId.endsWith(WINDOW) ? rowId.slice(0, -WINDOW.length) : rowId);

const DAYS_AHEAD = 400;
const LESSON_KIND: Record<CourseKind, EntryKind> = {
  lecture: "lecture",
  exercise: "exercise",
  tutorial: "tutorial",
  seminar: "seminar",
  other: "course",
};

/** "Vorlesung Mathematik I": Alma's titles name their kind only sometimes, and a page called "Mathematik I" says too little. */
function lessonTitle(title: string, kind: CourseKind): string {
  const clean = withoutPassword(title);
  return kind === "other" || courseKindOf(clean) !== "other" ? clean : `${COURSE_KIND_LABEL[kind]} ${clean}`;
}

function lessonHint({ session, series }: TimetableEntry): string {
  const { usual } = session;
  const moved = usual && (usual.startMinute !== session.startMinute || usual.endMinute !== session.endMinute);
  const otherRoom = usual?.room !== undefined && usual.room !== session.room;
  return joinParts(
    session.status === "extra" ? "Zusatztermin" : null,
    moved ? `sonst ${timeRange(usual.startMinute, usual.endMinute)}` : null,
    otherRoom ? `sonst ${roomName(usual.room as string)}` : null,
    unofficialLabel(session.unofficial, roomName),
    // A lecture's group says nothing to a student, as everywhere in the app.
    series.kind === "lecture" ? null : groupLabel(series.group),
  );
}

function lessonRow(entry: TimetableEntry): EntryRow {
  const { session, series } = entry;
  const place = session.room !== undefined ? roomName(session.room) : session.online ? "Online" : undefined;
  const hint = lessonHint(entry);
  return {
    // By its usual hour: a lesson moved within its day stays the same page.
    id: `${series.id}|${session.date}|${session.usual?.startMinute ?? session.startMinute}`,
    // In the title: the month's cards and Notion's calendar app show little else.
    title: `${session.status === "cancelled" ? "Fällt aus: " : ""}${lessonTitle(series.title, series.kind)}`,
    when: { date: session.date, start: session.startMinute, end: session.endMinute },
    kind: LESSON_KIND[series.kind],
    ...(series.moduleCode !== undefined ? { module: series.moduleCode } : {}),
    ...(place !== undefined ? { place } : {}),
    ...(hint ? { hint } : {}),
    ...(series.sourceUrl !== undefined ? { link: series.sourceUrl } : {}),
    done: false,
    tickable: false,
  };
}

/** A date in the words of its row in Termine. `event`: the one it stands for, by which the app names it. */
function dateRow(date: AgentDate, event: StudyEvent | undefined, today: StudyRows["today"]): EntryRow {
  const { registration } = date;
  // The agent's title has lost the course's password already.
  const named = event && { ...event, title: date.title };
  const states = event ? eventPills(event).map((pill) => pill.label) : [];
  const base = {
    title: named ? (registration ? registrationTitle(named) : eventTitle(named)) : date.title,
    ...(date.module !== undefined ? { module: date.module } : {}),
    ...(date.place ? { place: date.place } : {}),
    ...(date.link ? { link: date.link } : {}),
    done: date.done,
    tickable: true,
  };
  if (registration) {
    // A window stands on the day it closes, the one that must not be missed; its opening is the hint.
    const { opens, opensAt, closes, closesAt } = registration;
    const day = closes ?? opens ?? date.date;
    const minute = closes !== undefined ? closesAt : opensAt;
    const hint = joinParts(
      closes !== undefined && opens !== undefined
        ? `ab ${shortDate(opens, today)}${opensAt !== undefined ? `, ${time(opensAt)}` : ""}`
        : closes === undefined
          ? "Anmeldung beginnt"
          : null,
      ...states,
    );
    return {
      ...base,
      id: `${date.id}${WINDOW}`,
      when: { date: day, ...(minute !== undefined ? { start: minute } : {}) },
      kind: "registration",
      ...(hint ? { hint } : {}),
    };
  }
  const hint = joinParts(...states);
  return {
    ...base,
    id: date.id,
    when: {
      date: date.date,
      ...(date.endDate !== undefined ? { endDate: date.endDate } : {}),
      ...(date.start !== undefined ? { start: date.start } : {}),
      ...(date.end !== undefined ? { end: date.end } : {}),
    },
    kind: date.kind === "exam" || date.kind === "deadline" ? date.kind : "event",
    ...(hint ? { hint } : {}),
  };
}

export function notionRows(snapshot: AppSnapshot): StudyRows {
  const today = toBerlin(snapshot.clock.now()).date;
  const from = semesterBounds(semesterOfDate(today)).start;
  const to = addDays(today, DAYS_AHEAD);
  const lessons = entriesBetween(snapshot.timetable, from, to)
    // A holiday is no lesson that was called off: the calendar stays empty there.
    .filter(({ session }) => session.cancelledBy !== "break")
    .map(lessonRow);
  const { events, courseWindows = [] } = snapshot.study;
  const byId = new Map([...events, ...courseWindows].map((event) => [event.id, event]));
  const dates = agentDates(snapshot.study, today, { from, to }).map((date) => dateRow(date, byId.get(date.id), today));
  // One row per id; two groups of one series at the same hour would otherwise fight over one page.
  const entries = [...new Map([...lessons, ...dates].map((row) => [row.id, row])).values()];
  const tasks = snapshot.todos.map((todo) => ({
    id: todo.id,
    title: todo.text,
    ...(todo.due !== undefined ? { due: todo.due } : {}),
    ...(todo.moduleCode !== undefined ? { module: todo.moduleCode } : {}),
    done: todo.done,
  }));
  const used = new Set([...entries, ...tasks].map((row) => row.module));
  const modules = agentModules(snapshot.study)
    .filter((module) => used.has(module.code) || module.status !== "open" || module.semester !== undefined)
    .map((module): ModuleRow => ({
      code: module.code,
      name: module.name,
      ects: module.ects,
      status: MODULE_STATUS_LABEL[module.status],
      ...(module.semester !== undefined ? { semester: module.semester } : {}),
    }));
  return { today, entries, tasks, modules };
}
