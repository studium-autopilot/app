/**
 * Props of the large widget: the plan week (Monday to Friday; on the weekend the coming week) as a grid of two-hour blocks, the
 * university's rhythm (8–10, 10–12, …). Rows share the widget's height evenly; a session sits in the block it starts in and
 * continues through the blocks it spans. Every box names its module, so there is no legend under the grid, and the grid has its
 * height (`weekBox.ts` sets the boxes' lines for the widget's size on this device). Sessions sharing a block share one box that
 * lists them by module, as Heute's week does (`weekShared.ts`).
 */
import {
  addDays,
  isoWeek,
  planWeek,
  weekday,
  type BerlinTime,
  type WidgetSession,
  type WidgetSnapshot,
} from "@studium-autopilot/core";
import { COURSE_KIND_LABEL, dayOfMonth, unofficialLabel, weekdayShort } from "../src/ui/text";
import type { WeekCell, WeekDay, WeekProps, WidgetColours } from "./props";
import { SMALLEST_LARGE, type WidgetSize } from "./size";
import { ALMA_ONLY, emptyWeekText, sessionSwatch } from "./today";
import { boxSpace, boxText, textSpace } from "./weekBox";
import { sharedText } from "./weekShared";

const BLOCK = 120;
/** At least this many rows (8–18), so a week with two sessions still reads as a timetable. */
const MIN_ROWS = 5;
const FIRST_DEFAULT = 4; // 8:00
const LAST_DEFAULT = 8; // 16:00–18:00
const blockOf = (minute: number) => Math.floor(minute / BLOCK);

function rowRange(sessions: readonly WidgetSession[]): { first: number; last: number } {
  let first = Math.min(...sessions.map((s) => blockOf(s.startMinute)));
  let last = Math.max(...sessions.map((s) => blockOf(Math.max(s.startMinute, s.endMinute - 1))));
  while (last - first + 1 < MIN_ROWS && last < LAST_DEFAULT) last++;
  while (last - first + 1 < MIN_ROWS && first > FIRST_DEFAULT) first--;
  while (last - first + 1 < MIN_ROWS) last++;
  return { first, last };
}

/** A session in one block: where it starts, or its continuation from the block above. */
interface Placed {
  session: WidgetSession;
  continuation: boolean;
  /** The block it starts in is shared: its continuation goes on as the shared box, as Heute's week draws one box for the span. */
  shared: boolean;
}

function cell(placed: Placed, block: string, lines: WeekCell["lines"]): WeekCell {
  const { session, continuation } = placed;
  const cancelled = session.cancelReason !== null;
  return {
    // The block's own key first: the same module at the same time on two days, or continuing over two blocks, keeps apart.
    key: `${block}-${session.startMinute}-${session.endMinute}-${session.moduleCode ?? session.kind}${continuation ? "-c" : ""}`,
    swatch: sessionSwatch(session),
    outlined: session.kind !== "lecture" && !session.exception,
    lines: continuation ? [] : lines,
    // For the layout before 17.11., which an installed app can fall back to (`WeekCell.title`).
    title: continuation ? "" : (session.moduleCode ?? COURSE_KIND_LABEL[session.kind]),
    detail: continuation ? "" : cancelled ? "Fällt aus" : (unofficialLabel(session.unofficial) ?? session.room ?? ""),
    flagged: session.exception,
    struck: cancelled && !continuation,
    shared: false,
    groups: [],
    more: "",
    moreLabel: "",
  };
}

/**
 * A block's box: its session's, or one shared box listing the sessions in it (`weekShared.ts`); where all of them continue from
 * the block above, the shared box's continuation, empty (a session's own where it alone continues from a box of its own).
 */
function blockCells(placed: readonly Placed[], key: string, column: number, row: number, lines: number): WeekCell[] {
  const only = placed.length === 1 && !(placed[0]?.continuation && placed[0].shared) ? placed[0] : undefined;
  if (only)
    return [cell(only, key, only.continuation ? [] : boxText(only.session, textSpace(column, 1), lines, column))];
  if (!placed.length) return [];
  const sessions = placed.every((p) => p.continuation) ? [] : placed.map((p) => p.session);
  const { groups, more, moreLabel, names } = sharedText(sessions, column, row);
  return [
    {
      key: `${key}-shared`,
      swatch: "quiet",
      outlined: true,
      // For a layout before 18.11.: every group's lines and "+n" in one box, the names as its title.
      lines: [
        ...groups.flatMap((group) => group.lines),
        ...(more ? [{ text: more, tone: "name" as const, after: "" }] : []),
      ],
      title: [names, more].filter(Boolean).join(" "),
      detail: "",
      flagged: false,
      struck: false,
      shared: true,
      groups,
      more,
      moreLabel,
    },
  ];
}

export function weekProps(
  snapshot: WidgetSnapshot,
  at: BerlinTime,
  colours: WidgetColours,
  size: WidgetSize = SMALLEST_LARGE,
): WeekProps {
  const plan = planWeek(at.date);
  const week = snapshot.weeks.find((w) => w.monday === plan.monday);
  const sessions = (week?.sessions ?? []).filter((s) => !s.placeholder && weekday(s.date) <= 5);
  const dates = [0, 1, 2, 3, 4].map((offset) => addDays(plan.monday, offset));
  const base = {
    colours,
    heading: `${plan.shifted ? "Nächste Woche" : "Woche"}${snapshot.onlyAlma ? ALMA_ONLY : ""}`,
    weekLabel: `KW ${week?.isoWeek ?? isoWeek(plan.monday).week}`,
  };
  const labelled = (date: string): Omit<WeekDay, "blocks"> => ({
    key: date,
    label: `${weekdayShort(date)} ${dayOfMonth(date)}.`,
    today: date === at.date,
  });

  if (sessions.length === 0) {
    const empty = week
      ? emptyWeekText(week.empty, at.date, snapshot.onlyAlma)
      : emptyWeekText(null, at.date, snapshot.onlyAlma);
    return { ...base, hours: [], days: dates.map((date) => ({ ...labelled(date), blocks: [] })), legend: [], empty };
  }

  const { first, last } = rowRange(sessions);
  const rows = last - first + 1;
  const { column, row: height, lines } = boxSpace(size, rows);
  const days = dates.map((date): WeekDay => {
    const blocks: Placed[][] = Array.from({ length: rows }, () => []);
    for (const session of sessions.filter((s) => s.date === date)) {
      const from = Math.max(first, blockOf(session.startMinute));
      const to = Math.min(last, blockOf(Math.max(session.startMinute, session.endMinute - 1)));
      for (let block = from; block <= to; block++)
        blocks[block - first]?.push({ session, continuation: block !== from, shared: false });
    }
    const shared = new Set(
      blocks
        .filter((placed) => placed.length > 1)
        .flatMap((placed) => placed.filter((p) => !p.continuation).map((p) => p.session)),
    );
    for (const p of blocks.flat()) p.shared = shared.has(p.session);
    return {
      ...labelled(date),
      blocks: blocks.map((placed, row) => blockCells(placed, `${date}-${row}`, column, height, lines)),
    };
  });

  return {
    ...base,
    hours: Array.from({ length: rows }, (_, i) => String(((first + i) * BLOCK) / 60)),
    days,
    legend: [],
    empty: "",
  };
}
