/**
 * What the app turns into the widgets' timelines after every refresh and every change to dates. It holds dates, not
 * "today/tomorrow", so the widgets stay right for days without the app running. Titles follow the lock-screen rule
 * (`lockScreenTitle`): central and own titles only, never course or assignment titles (join passwords hide in them).
 */
import type { CourseKind, StudyEvent, UnofficialHint } from "../../events/types";
import type { ModuleCode } from "../../moduleCode";
import { toBerlin, type Clock } from "../../time/berlin";
import { addDays, type IsoDate } from "../../time/isoDate";
import { moduleShortName } from "../catalog/lookup";
import type { StudyData } from "../data";
import { lockScreenTitle } from "../../sources/lockScreen";
import { deadlines } from "../exams/deadlines";
import { examsInChosenSitting } from "../exams/exams";
import { planWeek } from "../semester/weeks";
import { matters } from "./dashboard";
import type { Timetable } from "../timetable/sessions";
import { weekGrid, withShortCodes, type CancelReason, type EmptyWeek } from "../timetable/weekGrid";

const WEEKS = 3;

export interface WidgetSession {
  date: IsoDate;
  startMinute: number;
  endMinute: number;
  moduleCode?: ModuleCode;
  /**
   * The module's name as the app's week names it (`moduleShortName`), with the module code only. A session without a module has
   * none: its course title stays off the widgets.
   */
  moduleName?: string;
  /** The code where a box has no room for the whole, as the week's boxes shorten it (`GridItem.shortCode`); absent: the whole. */
  shortCode?: string;
  kind: CourseKind;
  room?: string;
  colour: number;
  online: boolean;
  cancelReason: CancelReason | null;
  exception: boolean;
  /** What the cohort's chat says differs this time, confirmed by no official source (`Session.unofficial`). */
  unofficial?: UnofficialHint;
  placeholder: boolean;
  startsOn?: IsoDate;
}

/** An open deadline or exam: one row each, whatever the widget shows of it. */
export interface WidgetDue {
  kind: "deadline" | "exam" | "interimTest";
  /** First and last day; the same day for a single date. */
  start: IsoDate;
  end: IsoDate;
  startMinute?: number;
  endMinute?: number;
  /** Only where the lock-screen rule allows it; else the widget names the module (or the kind). */
  title?: string;
  moduleCode?: ModuleCode;
  /** As `WidgetSession.moduleName`: the home-screen widgets name the module by it, the lock screen by its code. */
  moduleName?: string;
  estimated: boolean;
  /** From the cohort's chat, confirmed by no official source: the widget says "inoffiziell" for "geschätzt". */
  unofficial?: true;
  /** A real exam in the resit sitting. */
  resit: boolean;
}

/** As the week grid's, or the portal that holds the timetable where the app can't have it: no widget calls such a day free. */
export type WidgetEmptyWeek = EmptyWeek | { kind: "elsewhere"; portal: string };

export interface WidgetSnapshot {
  /** Instant of writing (ms since epoch). */
  generatedAt: number;
  today: IsoDate;
  /** Another university teaches part of the degree: the sessions are Alma's, and every day and week says so. */
  onlyAlma?: true;
  /** The plan week and the two after it. */
  weeks: readonly {
    monday: IsoDate;
    isoWeek: number;
    empty: WidgetEmptyWeek | null;
    sessions: readonly WidgetSession[];
  }[];
  /** Every open deadline Heute's tile may name (`matters`) and every exam of the chosen sittings, interim tests flagged. */
  due: readonly WidgetDue[];
}

function dueRow(data: StudyData, kind: WidgetDue["kind"], event: StudyEvent, end: IsoDate, resit: boolean): WidgetDue {
  const title = lockScreenTitle(event);
  return {
    kind,
    start: event.start,
    end,
    ...(event.startMinute !== undefined ? { startMinute: event.startMinute } : {}),
    ...(event.endMinute !== undefined ? { endMinute: event.endMinute } : {}),
    ...(title !== null ? { title } : {}),
    ...(event.moduleCode !== undefined
      ? { moduleCode: event.moduleCode, moduleName: moduleShortName(data.catalog, event.moduleCode) }
      : {}),
    estimated: event.estimated,
    ...(event.unofficial ? { unofficial: true as const } : {}),
    resit,
  };
}

export function widgetSnapshot(
  data: StudyData,
  timetable: Timetable,
  clock: Clock,
  timetableIn?: string,
  onlyAlma = false,
): WidgetSnapshot {
  const generatedAt = clock.now();
  const now = toBerlin(generatedAt);
  const today = now.date;
  const first = planWeek(today).monday;
  const weeks = Array.from({ length: WEEKS }, (_, i) => {
    const grid = withShortCodes(weekGrid(timetable, data.calendar, addDays(first, 7 * i), now), data.catalog);
    const sessions = grid.items.map((item): WidgetSession => ({
      date: item.date,
      startMinute: item.startMinute,
      endMinute: item.endMinute,
      ...(item.moduleCode !== undefined
        ? { moduleCode: item.moduleCode, moduleName: moduleShortName(data.catalog, item.moduleCode) }
        : {}),
      ...(item.shortCode !== undefined ? { shortCode: item.shortCode } : {}),
      kind: item.kind,
      ...(item.room !== undefined ? { room: item.room } : {}),
      colour: item.colour,
      online: item.online,
      cancelReason: item.cancelReason,
      exception: item.exception,
      ...(item.unofficial !== undefined ? { unofficial: item.unofficial } : {}),
      placeholder: item.placeholder,
      ...(item.startsOn !== undefined ? { startsOn: item.startsOn } : {}),
    }));
    const empty: WidgetEmptyWeek | null =
      timetableIn !== undefined && grid.empty?.kind === "noSessions"
        ? { kind: "elsewhere", portal: timetableIn }
        : grid.empty;
    return { monday: grid.monday, isoWeek: grid.isoWeek, empty, sessions };
  });
  const due = [
    ...deadlines(data, today)
      .filter(matters)
      .map((deadline) => dueRow(data, "deadline", deadline.event, deadline.end, false)),
    ...examsInChosenSitting(data, today)
      .filter((exam) => exam.open)
      .map((exam) =>
        dueRow(data, exam.interimTest ? "interimTest" : "exam", exam.event, exam.date, exam.sitting === "resit"),
      ),
  ];
  return { generatedAt, today, ...(onlyAlma ? { onlyAlma } : {}), weeks, due };
}
