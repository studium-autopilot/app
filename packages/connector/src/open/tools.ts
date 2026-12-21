/**
 * The public endpoint's tools (`/open/mcp`): `dates` and `timetable` over the central data, and `mensa`. Same names, arguments
 * and row shapes as the student's tools, so an agent moving from one to the other reads them alike; `as_of` says the source is
 * the central data and when it was fetched, and the descriptions say what only the app's connector has.
 */
import {
  addDays,
  berlinToday,
  centralDates,
  centralLessons,
  daysBetween,
  type ModuleCode,
} from "@studium-autopilot/core";
import { ERRORS, FIELD_TEXT, NEXT, OPEN_INSTRUCTIONS, OPEN_TOOL_TEXT } from "../text";
import { mensa } from "../tools/mensa";
import { matches, resolveAmong, type Known } from "../tools/modules";
import { fitGroups, toolError } from "../tools/result";
import { A, B, central, compact, dateRow, lessonRow, O, output, S, span } from "../tools/rows";
import type { Endpoint, ToolDefinition } from "../tools/types";
import type { CentralView } from "./central";

const KINDS = ["all", "deadline", "exam", "registration", "event"] as const;

/** Modules the central data names, by their series and dates. */
function knownModules(view: CentralView): Known[] {
  const known = new Map<ModuleCode, Known>();
  for (const row of [
    ...view.timetable.series.map((series) => ({ module: series.moduleCode, title: series.title })),
    ...view.events.map((event) => ({ module: event.moduleCode, title: event.title })),
  ]) {
    if (row.module !== undefined && !known.has(row.module))
      known.set(row.module, { code: row.module, name: row.title, own: true });
  }
  return [...known.values()];
}

const unavailable = { ok: false as const, error: toolError("upstream_unavailable", ERRORS.centralDown) };

const dates: ToolDefinition = {
  name: "dates",
  ...OPEN_TOOL_TEXT.dates,
  personal: false,
  params: {
    kind: { kind: "choice", values: KINDS, fallback: "all", description: FIELD_TEXT.kind },
    from: { kind: "day", description: FIELD_TEXT.from },
    days: { kind: "integer", min: 1, max: 180, fallback: 30, description: FIELD_TEXT.datesDays },
    module: { kind: "module", description: FIELD_TEXT.module },
  },
  outputSchema: output({ as_of: O, from: S, to: S, dates: A, clamped: B, truncated: B, next: S }, [
    "as_of",
    "from",
    "to",
  ]),
  async run(args, context) {
    const load = await context.central.load();
    if (load.kind !== "ok") return unavailable;
    const view = load.data;
    const filter = resolveAmong(args.modules("module"), knownModules(view));
    if (!filter.ok) return filter;
    const today = berlinToday(context.clock);
    const kind = args.choice("kind");
    const from = args.day("from") ?? today;
    const to = addDays(from, args.integer("days") - 1);
    const rows = centralDates(view.events, today).filter((row) => {
      const { first, last } = span(row);
      return (kind === "all" || row.kind === kind) && matches(filter.codes, row.module) && last >= from && first <= to;
    });
    const body = compact({ from, to, dates: rows.map(dateRow), clamped: args.clamped });
    return {
      ok: true,
      value: fitGroups<{ date: string }>(
        central(view.fetchedAt, body),
        "dates",
        (row) => row.date,
        (day) => NEXT.rest("dates", `from=${day} days=${daysBetween(day, to) + 1}`),
      ),
    };
  },
};

const timetable: ToolDefinition = {
  name: "timetable",
  ...OPEN_TOOL_TEXT.timetable,
  personal: false,
  params: {
    module: { kind: "module", description: FIELD_TEXT.moduleRequired },
    from: { kind: "day", description: FIELD_TEXT.from },
    days: { kind: "integer", min: 1, max: 28, fallback: 7, description: FIELD_TEXT.timetableDays },
  },
  outputSchema: output({ as_of: O, from: S, to: S, lessons: A, clamped: B, truncated: B, next: S }, [
    "as_of",
    "from",
    "to",
  ]),
  async run(args, context) {
    const words = args.modules("module");
    if (!words.length) return { ok: false, error: toolError("invalid_argument", ERRORS.moduleRequired) };
    const load = await context.central.load();
    if (load.kind !== "ok") return unavailable;
    const view = load.data;
    const filter = resolveAmong(words, knownModules(view));
    if (!filter.ok) return filter;
    const from = args.day("from") ?? berlinToday(context.clock);
    const to = addDays(from, args.integer("days") - 1);
    const lessons = centralLessons(view.timetable, filter.codes ?? new Set(), from, to).map((lesson) =>
      lessonRow(lesson, () => undefined),
    );
    const body = compact({ from, to, lessons, clamped: args.clamped });
    return {
      ok: true,
      value: fitGroups<{ date: string }>(
        central(view.fetchedAt, body),
        "lessons",
        (lesson) => lesson.date,
        (day) => NEXT.rest("timetable", `from=${day} days=${daysBetween(day, to) + 1}`),
      ),
    };
  },
};

export const OPEN_TOOLS: readonly ToolDefinition[] = [timetable, dates, mensa];

/** The same for every caller, so clients may share its lists. */
export const OPEN: Endpoint = { tools: OPEN_TOOLS, instructions: OPEN_INSTRUCTIONS, cacheScope: "public" };
