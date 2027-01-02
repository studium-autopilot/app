/**
 * Which local notifications to schedule, re-planned on every refresh. Only mandatory dates
 * remind (`remindedDates`); iOS keeps at most 64 pending notifications per app, so the nearest come first and the rest wait for a
 * later refresh:
 * - deadlines: the day before at 18:00, and on the day at 08:00 when the deadline has a time after that. A period (Rückmeldung,
 *   a sheet's days) counts to its end: its first day at 09:00, a week before its end when it runs longer than two weeks, then
 *   as a deadline on its last day. Keyed by its start, a month-long Ausschlussfrist rang "Frist morgen" the day before it opened.
 *   An entry that asks to look something up (`lookUp`, "Prüfungstermine SS 2027 prüfen") rings once, on its day at 09:00;
 * - exams (also interim tests) the student writes this semester: 7 days and 1 day before, 18:00 (`writesExam`; a module's
 *   deadline or window rings only while they take the module then, `remindsStudent`); the week's reminder of a registered exam
 *   names the last day to withdraw (`withdrawBy`), and rings the evening before that day instead when the day comes no later
 *   than the week's reminder (an oral exam's 6 working days), so the one reminder still comes in time to withdraw;
 * - registration windows: the opening day at 09:00, a week before they close when they run longer than two weeks, and the day
 *   they close (`closes`, a talk's too when its window names only its opening) like a deadline's; a window open on one day only
 *   says so with its end, the evening before ("nur morgen") and on the day while it is open ("nur heute"), and a talk's window
 *   that opens on the talk's day has no evening before. An event with a window rings only as a registration, never also as a deadline,
 *   and one window under two titles rings once (`registrations`); ticked off ("Erledigt"), it rings no more.
 */
import {
  addDays,
  berlinToUtc,
  catalogModule,
  daysBetween,
  deadlines,
  examForm,
  moduleProcedureOf,
  examsInChosenSitting,
  firstUnsure,
  lastDay,
  namesSubmission,
  registrations,
  remindsStudent,
  semesterBounds,
  semesterOfDate,
  stateOf,
  withdrawalDeadline,
  writesExam,
  type Exam,
  type IsoDate,
  type StudyData,
  type StudyEvent,
} from "@studium-autopilot/core";

export const IOS_PENDING_LIMIT = 64;

/** A date that reminds the student, as the reminders count it. */
export interface Reminded {
  kind: "deadline" | "exam" | "registration";
  event: StudyEvent;
  /** A period's first day, a window's opening; an exam's day. */
  from?: IsoDate;
  /** When a period or window opens on its first day ("ab 16:00"). */
  fromMinute?: number;
  /** A deadline's (last) day, a window's closing day; an exam's day. */
  until?: IsoDate;
  /** The time that counts: a deadline's or window's end, an exam's start. */
  minute?: number;
  /** An exam's room as the source says it (it never goes on the lock screen). */
  place?: string;
  /** A registered exam's last day to withdraw without a reason, where the rules give one (`withdrawDay`). */
  withdrawBy?: IsoDate;
  /** A window's end is its own (`Registration.until`), not only the talk's day it closes with. */
  ownEnd?: true;
  /**
   * The other half of one submission (`Deadline.twin`: a central deadline and an ILIAS submission of one module, day and time),
   * which rings as this one. It never rings itself; "verschoben" keeps its mark, so a move after the pair parts is still told.
   */
  twin?: Reminded;
}

/** Rings as a registration (`registrations` lists every event with an opening or closing day). */
const hasWindow = (event: StudyEvent) =>
  event.registration?.from !== undefined || event.registration?.until !== undefined;

const opt = <K extends string, V>(key: K, value: V | undefined) =>
  value === undefined ? {} : ({ [key]: value } as Record<K, V>);

/**
 * Every mandatory date the student hasn't ticked, done or registered for: what the reminders and "verschoben" are about. A
 * central deadline and an ILIAS submission of one module, day and time are one item, under the central title (`namesSubmission`).
 */
export function remindedDates(data: StudyData, today: IsoDate): Reminded[] {
  const out: Reminded[] = [];
  const deadlineItem = (event: StudyEvent): Reminded => {
    const [start, end] = [event.start, lastDay(event)];
    const minute = end > start ? event.endMinute : event.startMinute;
    return {
      kind: "deadline",
      event,
      from: start,
      until: end,
      ...opt("minute", minute),
      ...opt("fromMinute", end > start ? event.startMinute : undefined),
    };
  };
  for (const { event, twin } of deadlines(data, today)) {
    if (hasWindow(event) || !remindsStudent(event, data, today)) continue;
    // One submission rings once, under the half that may name it on the lock screen (`namesSubmission`).
    const other = twin !== undefined && remindsStudent(twin, data, today) ? twin : undefined;
    if (other && !namesSubmission(event, other)) continue;
    out.push({ ...deadlineItem(event), ...(other ? { twin: deadlineItem(other) } : {}) });
  }
  for (const exam of examsInChosenSitting(data, today)) {
    if (!exam.open || !writesExam(exam, data, today)) continue;
    out.push({
      kind: "exam",
      event: exam.event,
      from: exam.date,
      until: exam.date,
      ...opt("minute", exam.startMinute),
      ...opt("place", exam.event.place),
      ...opt("withdrawBy", withdrawDay(exam, data)),
    });
  }
  const byId = new Map([...data.events, ...(data.courseWindows ?? [])].map((event) => [event.id, event]));
  const horizon = semesterBounds(semesterOfDate(addDays(semesterBounds(semesterOfDate(today)).end, 1))).end;
  for (const registration of registrations(data, today, { horizon })) {
    // A window the student is in already (their ILIAS group, or ticked off) is shown, never rung.
    if (registration.phase === "closed" || registration.registered) continue;
    // One row for two entries rings when either does (Alma's window of the student's course beside a central entry).
    if (
      !registration.eventIds.some((id) => {
        const event = byId.get(id);
        return event !== undefined && remindsStudent(event, data, today);
      })
    )
      continue;
    out.push({
      kind: "registration",
      event: registration.event,
      ...opt("from", registration.from),
      ...opt("fromMinute", registration.fromMinute),
      ...opt("until", registration.closes),
      ...opt("minute", registration.untilMinute),
      ...(registration.until !== undefined ? { ownEnd: true as const } : {}),
    });
  }
  // A sheet due per tutorial weekday while the student's group isn't known: its first open date rings (`firstUnsure`), and so does
  // a date that carries the student's ILIAS submission (`twin`), whose own reminders ring only through it.
  const first = new Set(firstUnsure(out, (item) => ({ event: item.event, day: item.until, minute: item.minute })));
  return out.filter((item) => first.has(item) || item.twin !== undefined);
}

/**
 * The last day to withdraw from an exam without a reason, as Prüfungen's row gives it: only while registered for it (before, there
 * is nothing to withdraw from), never for an interim test, which the module's registration doesn't cover, nor for an estimated
 * date, and none where the rules give no number for the form or aren't confirmed (`withdrawalDeadline`).
 */
function withdrawDay(exam: Exam, data: StudyData): IsoDate | undefined {
  const procedure = moduleProcedureOf(data.catalog, exam.moduleCode);
  if (!procedure || exam.moduleStatus !== "registered" || exam.interimTest || exam.estimated) return undefined;
  const form = examForm((exam.moduleCode && catalogModule(data.catalog, exam.moduleCode)?.assessment) || "");
  const attempt = exam.moduleCode ? stateOf(data.modules, exam.moduleCode)?.attempt : undefined;
  return withdrawalDeadline(procedure, exam.date, form, attempt) ?? undefined;
}

export type PlannedKind =
  | "deadline-open"
  | "deadline-week"
  | "deadline-eve"
  | "deadline-day"
  /** A central entry that asks to look something up (`lookUp`): on its day, never as a deadline. */
  | "look-up-day"
  | "exam-week"
  | "exam-eve"
  | "registration-open"
  | "registration-week"
  | "registration-eve"
  /** The evening before a window open on one day only, with its own end. */
  | "registration-one-day-eve"
  /** That window's own day, while it is open (`oneDayMinute`). */
  | "registration-one-day"
  | "registration-day";

export interface PlannedNotification {
  /** Stable per event, kind and day. */
  id: string;
  at: number;
  kind: PlannedKind;
  event: StudyEvent;
  /** The time the notification names (deadline, exam start, registration end). */
  minute?: number;
  /** The last day a period or window runs, for "bis Mo 15.02." on its opening and a week before. */
  until?: IsoDate;
  /** On a registered exam's week reminder: the last day to withdraw, never one over when it rings (`planNotifications`). */
  withdrawBy?: IsoDate;
}

const EVENING = 18 * 60;
const MORNING = 8 * 60;
const OPENING = 9 * 60;
const WEEK = 7;
/** A period or window longer than this rings a week before it ends too; a shorter one opened only days before. */
const LONG = 2 * WEEK;

export function planNotifications(
  data: StudyData,
  today: IsoDate,
  now: number,
  limit = IOS_PENDING_LIMIT,
): PlannedNotification[] {
  const out: PlannedNotification[] = [];
  // `key` is the day in the id when it rings on another (an exam's week reminder moved to its last day to withdraw).
  const add = (
    kind: PlannedKind,
    item: Reminded,
    date: IsoDate,
    minute: number,
    named?: number,
    until?: IsoDate,
    withdrawBy?: IsoDate,
    key = date,
  ) => {
    const at = berlinToUtc(date, minute);
    if (at <= now) return;
    out.push({
      id: `${kind}|${item.event.id}|${key}`,
      at,
      kind,
      event: item.event,
      ...opt("minute", named),
      ...opt("until", until),
      ...opt("withdrawBy", withdrawBy),
    });
  };
  // The reminders before an end: a week before when the period is longer, the evening before, and that morning.
  const beforeEnd = (prefix: "deadline" | "registration", item: Reminded, end: IsoDate, eve: boolean) => {
    if (item.from !== undefined && daysBetween(item.from, end) > LONG)
      add(`${prefix}-week`, item, addDays(end, -WEEK), EVENING, item.minute, end);
    if (eve) add(`${prefix}-eve`, item, addDays(end, -1), EVENING, item.minute);
    if (item.minute !== undefined && item.minute > MORNING) add(`${prefix}-day`, item, end, MORNING, item.minute);
  };

  for (const item of remindedDates(data, today)) {
    const { from, until } = item;
    if (item.kind === "exam" && from !== undefined) {
      // A last day to withdraw on or before the week's reminder (an oral exam's 6 working days, always: they span a weekend; a
      // written exam's single day never) moves that one reminder to the evening before it, under the same id, so a change of
      // registration moves it rather than adds one. Once that evening is over nothing rings a week before either: the plan
      // after it rang would ring again (Philip, 06.12.).
      const week = addDays(from, -WEEK);
      const { withdrawBy } = item;
      const ring = withdrawBy !== undefined && withdrawBy <= week ? addDays(withdrawBy, -1) : week;
      add("exam-week", item, ring, EVENING, item.minute, undefined, withdrawBy, week);
      add("exam-eve", item, addDays(from, -1), EVENING, item.minute);
    } else if (item.kind === "deadline" && item.event.lookUp && from !== undefined) {
      // "Prüfungstermine SS 2027 prüfen" is done on its day (the plan comes out then), so nothing rings the evening before.
      add("look-up-day", item, from, Math.max(OPENING, item.fromMinute ?? item.minute ?? 0));
    } else if (item.kind === "deadline" && from !== undefined && until !== undefined) {
      // At 09:00, or when it opens later that day ("ab 16:00").
      if (until > from) add("deadline-open", item, from, Math.max(OPENING, item.fromMinute ?? 0), item.minute, until);
      beforeEnd("deadline", item, until, true);
    } else if (item.kind === "registration") {
      // A window open on one day only, with its own end, says so each time with its end: "nur morgen" the evening before, not
      // "endet morgen" of a window not open yet, and "nur heute" on the day in place of "Anmeldung offen", which reads as if it
      // stayed open, and of "endet heute", which could ring before it opens (10:00-16:00). Either may be the only one a plan
      // still holds: one made after 18:00 the evening before keeps only the day's.
      if (from !== undefined && from === until && item.ownEnd) {
        add("registration-one-day-eve", item, addDays(from, -1), EVENING, item.minute);
        const minute = oneDayMinute(item.fromMinute, item.minute);
        if (minute !== undefined) add("registration-one-day", item, from, minute, item.minute);
        continue;
      }
      // At 09:00, or when it opens later that day ("ab 16:00").
      if (from !== undefined) add("registration-open", item, from, Math.max(OPENING, item.fromMinute ?? 0));
      // A talk's window that opens on the talk's own day isn't open the evening before, and its end is only the talk's day:
      // "Anmeldung offen" rings on it, nothing else.
      if (until === undefined || from === until) continue;
      beforeEnd("registration", item, until, true);
    }
  }

  const unique = new Map(out.map((n) => [n.id, n]));
  return [...unique.values()].sort((a, b) => a.at - b.at || (a.id < b.id ? -1 : 1)).slice(0, limit);
}

/**
 * When a one-day window rings on its day: at 09:00 as an opening does, or at 08:00 as a deadline's morning when it closes by
 * 09:00, either at its opening when that is later. Never before 08:00, as no other reminder rings at night, and never once it
 * has closed: one closing by 08:00, or whose hours contradict themselves, rings only the evening before.
 */
function oneDayMinute(fromMinute = 0, untilMinute = 24 * 60): number | undefined {
  return [OPENING, MORNING].map((slot) => Math.max(slot, fromMinute)).find((minute) => minute < untilMinute);
}
