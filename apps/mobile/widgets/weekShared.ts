/**
 * The large widget's shared box: the sessions of one block of a day (at the same time, or one still running when the next
 * begins) in one box that lists them by module, as Heute's week lists a shared slot (`ParallelBox`; Philip, 17.11.: "Stack
 * names like the app"). Side by side, half a column (25 pt on an iPhone) said only a code: "S100 | E210", "B180 +2".
 *
 * What it says is the app's (`parallelEntries`, `parallelSet`): each module's short name whole, under it a cancelled session's
 * "Fällt aus" or the cohort's word, the rooms where lines are left; where not every name fits, the names that do and "+n".
 * Never a code. Only the frame and the lines are the widget's (`WEEK_LAYOUT`).
 */
import type { WidgetSession } from "@studium-autopilot/core";
import { roomForm } from "../src/ui/boxLines";
import { COURSE_KIND_LABEL } from "../src/ui/labels";
import { moreLine, parallelSet } from "../src/ui/parallelLines";
import { unofficialLabel } from "../src/ui/unofficial";
import { parallelEntries, roomStyleFor } from "../src/ui/weekBoxes";
import type { WeekGroup, WeekLine } from "./props";
import { quietlyCancelled, sessionSwatch } from "./today";
import { toMeasured, WEEK_LAYOUT } from "./weekBox";

/**
 * The text width (points) and the lines of a shared box in a day's `column`, a block row `row` points high, and the width of its
 * last line ("+2 weitere"), which spans the box without a bar.
 */
export function sharedSpace(column: number, row: number): { width: number; lines: number; more: number } {
  const L = WEEK_LAYOUT;
  const inside = column - 2 * L.sharedBorder - L.padLeading - L.padTrailing;
  return {
    width: inside - L.bar - L.barGap,
    more: inside,
    lines: Math.max(1, Math.floor((row - 2 * L.sharedBorder - L.padTop) / L.line)),
  };
}

/** A module's name as a widget gives it: its short name, without a module its kind, never a course title. */
const nameOf = (session: WidgetSession) => session.moduleName ?? session.moduleCode ?? COURSE_KIND_LABEL[session.kind];

/**
 * What a shared box of `sessions` says in a day's `column`, a block row `row` points high: its groups, "+2 weitere", "+2" or "" and
 * what VoiceOver says for it (`moreLine`), and the names of the modules it names on one line (a layout before 18.11. draws that
 * as the box's title).
 */
export function sharedText(sessions: readonly WidgetSession[], column: number, row: number): { groups: WeekGroup[]; more: string; moreLabel: string; names: string } {
  const style = roomStyleFor(toMeasured(column));
  const space = sharedSpace(column, row);
  const { width, lines } = space;
  // A session without a module stands apart under its kind, as in a box of its own (`title` keys the app's grouping).
  const items = sessions.map((session) => ({ ...session, title: nameOf(session) }));
  const entries = parallelEntries(items, nameOf, true).map((entry, i) => {
    const hint = sessions[i]?.cancelReason ? null : unofficialLabel(sessions[i]?.unofficial, (room) => roomForm(room, style));
    // A widget has no ⓘ to tap: the cohort's word says "inoffiziell" in words, as a box of its own says it.
    return hint ? { ...entry, note: { text: hint, face: "bold" as const } } : entry;
  });
  const { groups } = parallelSet(entries, toMeasured(width), lines, style);
  const more = moreLine(groups, sessions.length, toMeasured(space.more));
  const line = (text: string, tone: WeekLine["tone"], after = ""): WeekLine => ({ text, tone, after });
  return {
    groups: groups.map(({ members, content, details }) => {
      const inGroup = members.map((i) => sessions[i]!);
      const first = inGroup[0]!;
      const changed = inGroup.some((s) => s.exception);
      const quiet = inGroup.every(quietlyCancelled);
      const name = content.name.map((text, i) => line(text, "name", i === content.name.length - 1 ? (content.roomInline ?? "") : ""));
      return {
        key: `${first.startMinute}-${first.moduleCode ?? first.kind}-${members[0]}`,
        swatch: changed ? "exception" : sessionSwatch(first),
        lines: [...name, ...(content.note ?? []).map((text) => line(text, "note")), ...[...(content.room ?? []), ...details.flat()].map((text) => line(text, "room"))],
        flagged: changed,
        struck: inGroup.every((s) => s.cancelReason !== null) && !quiet,
      };
    }),
    more: more?.text ?? "",
    moreLabel: more?.label ?? "",
    names: groups.map(({ members }) => nameOf(sessions[members[0] ?? 0]!)).join(" / "),
  };
}
