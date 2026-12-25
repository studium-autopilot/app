/** The facts Heute's designs draw, from the app's data at one moment (`dayTypes.ts`); plain, so they test without React Native. */
import {
  changeGroups,
  dashboardTiles,
  examsInChosenSitting,
  daysBetween,
  isDone,
  isOtherProgramme,
  lectureFreeDays,
  nextUp,
  planWeek,
  quietWeek,
  weekGrid,
  type IsoDate,
  type NextItem,
  type StudyData,
  type Timetable,
  type SessionChange,
} from "@studium-autopilot/core";
import type { EnrollmentCheck } from "../../../state/connections";
import { distance, endsSoon, guessWord, joinParts, shortDate, time, weekdayLong } from "../../../ui/text";
import { openRegistrationAction } from "../../../ui/charts/pure";
import type { PlanTotals } from "../../learning/todayModel";
import { breakName } from "../../model/calendarNames";
import { deadlineWhen, eventTitle } from "../../model/events";
import { quietWeekText } from "../../shared/quietWeekText";
import type { MissingData } from "../dataState";
import { learnTile, noDeadline, noExam, NOT_LOADED } from "../emptyTiles";
import { examTileTime } from "../examTile";
import { noticeRows } from "../notices";
import { registrationsDue } from "../registrationDue";
import { blockOf, examEnd, hours } from "./blocks";
import type { Block, Day, Deadline, Moment } from "./dayTypes";
import { horizonOf } from "./horizon";
import { newsOf } from "./news";

/** What the designs' taps open; the hook hands over the app's own ways (`useDay`). */
export interface DayLinks {
  item: (item: NextItem) => void;
  exam: (id: string) => void;
  event: (id: string) => void;
  changes: () => void;
  documents: () => void;
  exams: () => void;
  /** Prüfungen over Heute, so back leads here again. */
  registration: () => void;
  plan: () => void;
  cards: () => void;
}

export interface DayInput {
  study: StudyData;
  timetable: Timetable;
  today: IsoDate;
  minute: number;
  /** The series of a course whose group the student hasn't named, each with its course (`nextUp`). */
  unsure: ReadonlyMap<string, string>;
  changes: readonly SessionChange[];
  iliasChanges: number;
  newDocuments: number;
  cards: number;
  plan: PlanTotals;
  enrollments: EnrollmentCheck | null;
  missing: MissingData & { login: boolean };
  login: Day["login"];
  age: Day["age"];
  moduleColour: (code: string | undefined) => string;
  examColour: string;
  links: DayLinks;
}

/** Up to this many days ahead the next class is named by its weekday; from then on the days count, sooner in a break. */
const FAR_DAYS = 7;
const FAR_IN_BREAK = 4;
/** So near, an interim test stands with the next deadline and the next exam. */
const TEST_DAYS = 7;

export function dayOf(input: DayInput): Day {
  const { study, timetable, today, minute, unsure, missing, links } = input;
  const { catalog } = study;
  const tiles = dashboardTiles(study, today);
  const next = nextUp(study, timetable, { date: today, minute }, unsure);
  const date = next?.date ?? today;
  const away = daysBetween(today, date);
  const context = { ...input, catalog, open: links.item };
  const block = (item: NextItem) => blockOf(item, context);
  const byStart = (a: Block, b: Block) => a.start - b.start || a.end - b.end;
  // From midnight on: what is over today belongs to the drawn day too.
  const whole = nextUp(study, timetable, { date, minute: 0 }, unsure);
  const blocks = [...(whole?.cancelled ?? []), ...(whole?.lead ?? []), ...(whole?.rest ?? [])]
    .filter((item) => (item.kind === "exam" ? item.exam.date : item.session.date) === date)
    .map(block)
    .sort(byStart);
  const [lead = null, ...beside] = (next?.lead ?? []).map(block);
  const free = lectureFreeDays(study.calendar)(today);
  const far = away >= (free?.break ? FAR_IN_BREAK : FAR_DAYS);
  const moment: Moment = !lead ? "none" : next?.running ? "running" : away === 0 ? "today" : far ? "far" : "soon";

  const deadline = tiles.nextDeadline;
  const rows = noticeRows({
    groups: changeGroups(input.changes),
    ilias: input.iliasChanges,
    newDocuments: input.newDocuments,
    today,
    always: false,
    missing,
  });
  const changed = rows.find((row) => row.kind === "changes");
  const news = newsOf(changeGroups(input.changes), catalog, today);
  const other = isOtherProgramme(study.profile);
  const exam = other ? undefined : tiles.nextExams.find((item) => item.event.id !== lead?.key);
  const test = examsInChosenSitting(study, today).find(
    (item) =>
      item.interimTest &&
      item.open &&
      !(item.moduleStatus !== undefined && isDone(item.moduleStatus)) &&
      !(item.date === today && item.startMinute !== undefined && examEnd(item.event, item.startMinute) <= minute) &&
      daysBetween(today, item.date) <= TEST_DAYS &&
      !blocks.some((drawn) => drawn.key === item.event.id),
  );

  return {
    today,
    minute,
    moment,
    date,
    away,
    blocks,
    lead,
    beside,
    later: [...(next?.cancelled ?? []).map(block), ...(next?.rest ?? []).map(block).sort(byStart)],
    big: bigOf(moment, lead, { minute, date, today, away }),
    pause: free?.break ? (breakName(free.break) ?? "Vorlesungsfrei") : free && far ? "Vorlesungsfrei" : null,
    ...horizonOf({ ...input, date, deadline: deadline?.keyDate ?? null }),
    registrations: registrationsDue(study, today, input.enrollments).map(({ window, unregistered }) => {
      const { what, left, warn } = openRegistrationAction(window, unregistered, today);
      const days = window.closes === undefined ? null : daysBetween(today, window.closes);
      return { key: window.event.id, count: unregistered, what, left, days, warn, open: links.registration };
    }),
    changes: changed
      ? {
          count: news.length + input.iliasChanges,
          ilias: input.iliasChanges,
          spoken: joinParts(
            changed.title,
            ...news.map((item) => `${item.when} ${item.name} ${item.word}`),
            news.length > 0 && input.iliasChanges > 0 && `${input.iliasChanges} in ILIAS`,
          ),
          open: links.changes,
        }
      : null,
    news,
    documents: input.newDocuments ? { count: input.newDocuments, open: links.documents } : null,
    deadline: deadline
      ? {
          ...ahead(deadline.event, deadline.keyDate, deadline.keyMinute, today),
          when: joinParts(deadlineWhen(deadline, today), guessWord(deadline)),
          guess: guessWord(deadline),
          open: () => links.event(deadline.event.id),
        }
      : null,
    noDeadline: noDeadline(missing),
    exam: exam ? examOf(exam, today, links) : null,
    test: test ? examOf(test, today, links) : null,
    noExam: other || exam || lead?.exam ? null : { value: noExam(missing), open: links.exams },
    learn: other
      ? null
      : {
          open: input.plan.today.reduce((sum, row) => sum + row.minutes, 0),
          spent: input.plan.spent,
          ...learnTile(input.plan, input.cards, missing),
          go: links.plan,
        },
    cards: { count: input.cards, open: links.cards },
    empty: lead ? null : emptyOf(input),
    login: lead ? null : input.login,
    age: input.age,
  };
}

function ahead(
  event: Parameters<typeof eventTitle>[0],
  date: IsoDate,
  minute: number | undefined,
  today: IsoDate,
): Omit<Deadline, "when" | "guess" | "open"> {
  return {
    title: eventTitle(event),
    date,
    left: daysBetween(today, date),
    distance: distance(date, today),
    at: minute === undefined ? null : time(minute),
    soon: endsSoon(date, today),
  };
}

function examOf(exam: ReturnType<typeof dashboardTiles>["nextExams"][number], today: IsoDate, links: DayLinks) {
  const guess = guessWord(exam);
  return {
    ...ahead(exam.event, exam.date, exam.startMinute, today),
    guess,
    when: joinParts(shortDate(exam.date, today), distance(exam.date, today), examTileTime(exam, today), guess),
    open: () => links.exam(exam.event.id),
  } satisfies Deadline;
}

function emptyOf({ study, timetable, today, missing }: DayInput): Day["empty"] {
  if (missing.timetable || missing.central) return { title: NOT_LOADED, meta: "Stundenplan und Prüfungen" };
  const { monday } = planWeek(today);
  const now = { date: today, minute: 0 };
  const { empty } = weekGrid(timetable, study.calendar, monday, now);
  return quietWeekText(empty ?? { kind: "noSessions" }, quietWeek(timetable, study.calendar, monday, now), today);
}

/** A span as a number and its unit: "45" "Min.", from 100 minutes on "4:30" "Std.". */
function lasting(minutes: number): { value: string; unit: string } {
  return minutes < 100 ? { value: String(minutes), unit: "Min." } : { value: hours(minutes), unit: "Std." };
}

function bigOf(
  moment: Moment,
  lead: Block | null,
  { minute, date, today, away }: { minute: number; date: IsoDate; today: IsoDate; away: number },
): Day["big"] {
  if (!lead || moment === "none") return { before: "", value: "", unit: "", after: "" };
  if (moment === "running" && !lead.ends) return { before: "seit", value: time(lead.start), unit: "Uhr", after: "" };
  if (moment === "running") return { before: "noch", ...lasting(lead.end - minute), after: `bis ${time(lead.end)}` };
  if (moment === "far")
    return { before: "noch", value: String(away), unit: "Tage", after: `bis ${shortDate(date, today)}` };
  const day = away === 1 ? "morgen" : weekdayLong(date);
  const far = away > 1 ? distance(date, today) : "";
  if (!lead.timed) return { before: "", value: away === 0 ? "heute" : day, unit: "", after: far };
  if (moment === "today") return { before: "in", ...lasting(lead.start - minute), after: `um ${time(lead.start)}` };
  return { before: day, value: time(lead.start), unit: "", after: far };
}
