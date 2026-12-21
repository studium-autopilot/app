/**
 * The central data as agent rows, for the connector's public endpoint, which knows no student: the lessons of the named modules'
 * series (every group, cancellations as the central data gives them) and the central dates, built like the snapshot's rows but
 * without anyone's state: nothing done, nothing registered, no chosen sitting (an exam is listed with its own sitting).
 */
import type { StudyEvent } from "../events/types";
import type { ModuleCode } from "../moduleCode";
import { centralRegistrations } from "../study/exams/registrations";
import { compareByTime } from "../study/exams/relevance";
import { entriesBetween, type Timetable } from "../study/timetable/sessions";
import type { IsoDate } from "../time/isoDate";
import { agentLesson } from "./build";
import { agentDate, otherKind, registrationDate } from "./dates";
import type { AgentDate, AgentLesson } from "./types";

export function centralLessons(
  timetable: Timetable,
  codes: ReadonlySet<ModuleCode>,
  from: IsoDate,
  to: IsoDate,
): AgentLesson[] {
  const series = timetable.series.filter((one) => one.moduleCode !== undefined && codes.has(one.moduleCode));
  return entriesBetween({ series, sessions: timetable.sessions }, from, to).map(agentLesson);
}

/**
 * Exams and other dates by event, and the registration windows as the rows of Anmeldungen (`centralRegistrations`): a window
 * under two titles is one row, and a talk's closes when the app says it does.
 */
export function centralDates(events: readonly StudyEvent[], today: IsoDate): AgentDate[] {
  const rows: AgentDate[] = [];
  for (const event of events) {
    if (event.cancelled) continue;
    if (event.category === "exam" && (event.end === undefined || event.end <= event.start)) {
      rows.push({
        ...agentDate(event, "exam", false),
        exam: { sitting: event.resit ? "resit" : "main", interimTest: event.interimTest },
      });
      continue;
    }
    const kind = otherKind(event);
    if (kind !== null) rows.push(agentDate(event, kind, false));
  }
  const byId = new Map(events.map((event) => [event.id, event]));
  rows.push(...centralRegistrations(events, today).map((window) => registrationDate(window, byId)));
  return rows.sort((a, b) =>
    compareByTime({ date: a.date, minute: a.start, title: a.title }, { date: b.date, minute: b.start, title: b.title }),
  );
}
