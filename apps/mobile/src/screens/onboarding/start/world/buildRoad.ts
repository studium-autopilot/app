import {
  addDays,
  teachingDays,
  weekGrid,
  type IsoDate,
  type ProgrammeCatalog,
  type SemesterCalendar,
  type SemesterWeek,
  type Timetable,
} from "@studium-autopilot/core";
import type { Road, RoadDay, RoadFlag, RoadKind, RoadWeek } from "./roadModel";
import type { LaneModule } from "./lanes";
import { sampleBoxes, sampleFlags } from "./sample";
import { layoutOf } from "./weekLayout";
import { kindOf, roadBegins, weeksOf } from "./weeks";

const DAY = ["Mo", "Di", "Mi", "Do", "Fr"];
/** How far ahead the ground is drawn; what lies further is in the haze. */
const AHEAD = 20;

export interface RoadInput {
  calendar: SemesterCalendar;
  catalog: ProgrammeCatalog;
  today: IsoDate;
  minute: number;
  /** Null: the student hasn't said yet what they study, or nothing about its hours is published. */
  timetable: Timetable | null;
  /** The series that hang on a Variante not yet chosen: pale, as a possibility. */
  maybe?: ReadonlySet<string>;
  /** This semester's modules, for a programme whose hours aren't published: a lane each instead of invented hours. */
  modules: readonly LaneModule[];
  /** A day's column in Heute's week, and its hour, in points. */
  column: number;
  hour: number;
  /** A wide week, as an iPad's: its boxes say the module's code before its name, as Heute's do there. */
  codes?: boolean;
  /** One of the screen's own pixels, in points: Heute's lines are each this much higher than they are set (`linesFrom`). */
  pixel: number;
  /** Before anything is known: tiles that say what kinds of things will lie here, or (`empty`) only keep their places. */
  sample?: "said" | "empty";
  /** The same weeks as planned: a session that is off or elsewhere this time turns over from this. */
  asPlanned?: Timetable;
  /** The module colours of Heute's week, so that a course has one colour from its first sight on. */
  colours?: ReadonlyMap<string, number>;
  /** The week whose hours give every week its depth: Heute's own, as soon as the app has it. */
  measure?: Timetable;
  /** The student's own deadlines and exams, by date. */
  flags?: readonly { date: IsoDate; kind: RoadFlag["kind"]; minute: number }[];
}

const BREAK = { christmas: "Weihnachtspause", whitsun: "Pfingstpause", other: "Pause" } as const;

/** What stands on the ground where a time without lectures begins. */
function wordOf(week: SemesterWeek, kind: RoadKind, before: RoadKind | null): string | null {
  if (kind === before || kind === "lecture") return null;
  if (kind === "break") return BREAK[week.break?.kind ?? "other"];
  return kind === "exam" ? "Prüfungen" : "vorlesungsfrei";
}

/** The semester as it lies ahead: every week with its real days, and the student's own sessions once the programme is known. */
export function buildRoad(input: RoadInput): Road {
  const { calendar, today, timetable, catalog } = input;
  const now = roadBegins(calendar, today);
  const { own, weeks: all } = weeksOf(calendar, today);
  const at = all.findIndex((week) => week.monday === now);
  const teaching = teachingDays(calendar);
  const gridOf = (of: Timetable, monday = now) => weekGrid(of, calendar, monday, { date: today, minute: input.minute });
  const grid = timetable ? gridOf(timetable) : null;
  // A course may begin later than the lectures do: the first week that holds something says how deep a week is.
  const measured = (of: Timetable) =>
    all
      .slice(Math.max(0, at), Math.max(0, at) + AHEAD)
      .map((week) => gridOf(of, week.monday))
      .find((week) => week.items.length > 0);
  const layout = layoutOf(
    input,
    (input.measure && measured(input.measure)) ?? (timetable && measured(timetable)) ?? null,
  );
  const out: RoadWeek[] = [];
  let before: RoadKind | null = null;
  all.slice(0, Math.max(at + AHEAD, own)).forEach((week, i) => {
    const kind = kindOf(week);
    const index = i - at;
    const days = daysOf(week, kind, today, teaching);
    out.push({
      monday: week.monday,
      index,
      kind,
      days,
      boxes: input.sample
        ? sampleBoxes(kind, index, days, input.column, input.hour, input.sample)
        : kind === "lecture" && index >= 0
          ? layout.boxes(week.monday, index === 0 ? grid : null)
          : [],
      word: wordOf(week, kind, before),
      flags: input.sample === "said" ? sampleFlags(kind, index, days) : flagsOf(week.monday, index, layout, input),
    });
    before = kind;
  });
  return {
    key: JSON.stringify([
      catalog.id,
      out.filter((week) => week.index === 0 || week.index === 1).map((week) => week.boxes),
    ]),
    weeks: out,
    semester: own,
    depth: layout.height / input.column,
    hours: layout.hours,
    boxed: layout.boxed,
    dated: layout.dated,
  };
}

function daysOf(week: SemesterWeek, kind: RoadKind, today: IsoDate, teaching: (d: IsoDate) => boolean): RoadDay[] {
  if (kind === "break" || kind === "free") return [];
  return DAY.map((name, column) => ({ name, column, date: addDays(week.monday, column) }))
    .filter(({ date }) => kind === "exam" || teaching(date))
    .map(({ name, column, date }) => ({ name, column, number: String(Number(date.slice(8))), today: date === today }));
}

/** The deadlines and exams of a week, on their days and at their hours. */
function flagsOf(
  monday: IsoDate,
  index: number,
  layout: { from: number; hours: number },
  { flags }: RoadInput,
): RoadFlag[] {
  if (index < 0) return [];
  return (flags ?? []).flatMap(({ date, kind, minute }) => {
    const column = DAY.findIndex((_, i) => addDays(monday, i) === date);
    // The day begins at its far edge.
    const up = 1 - (minute / 60 - layout.from) / Math.max(1, layout.hours);
    return column < 0 ? [] : [{ kind, column, up: Math.max(0.12, Math.min(0.9, up)) }];
  });
}
