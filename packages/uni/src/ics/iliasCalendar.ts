/**
 * The ILIAS calendar feed, every entry of it:
 * - Exercise deadlines: an event linking to an `exc` object, usually with a kind suffix such as "(Abgabetermin)" or "(Feedback
 *   geben bis)". Every one is kept: one of an unknown kind under its title as written, an all-day one at the end of its day, a
 *   cancelled one marked so.
 * - Group sign-up windows: a group's "(Beginn der Anmeldung)" and "(Ende der Anmeldung)", paired by its ref.
 * - Everything else as written: sessions, course and group start and end (course titles can carry the join password, which
 *   `packages/core` cuts), other objects' dates.
 * Each keeps its description, without a join password: for a course the feed is the only place the app reads with the full text, as
 * the memberships page cuts it after about 125 characters.
 */
import type {
  IliasCalendarEntry,
  IliasDeadline,
  IliasDeadlineKind,
  IliasGroupWindow,
  IsoDate,
} from "@studium-autopilot/core";
import { addDays } from "@studium-autopilot/core";
import { ILIAS_ORIGIN } from "../config";
import { passwordFree } from "../ilias/passwords";
import { expandCalendar } from "./expand";
import { parseIcs, type IcsWarning } from "./parse";

export interface IliasCalendarCounts {
  deadlines: number;
  /** Deadlines whose title ends in no known kind, kept as written: the sign that ILIAS renamed "(Abgabetermin)". */
  unknownKind: number;
  /** Deadlines without a time, kept at the end of their day. */
  allDay: number;
  cancelled: number;
  windows: number;
  /** Sessions, course and group dates, other objects' dates and events without an ILIAS link. */
  entries: number;
}

export type IliasCalendarResult =
  | {
      kind: "calendar";
      deadlines: IliasDeadline[];
      windows: IliasGroupWindow[];
      entries: IliasCalendarEntry[];
      counts: IliasCalendarCounts;
      complete: boolean;
      warnings: IcsWarning[];
    }
  | { kind: "not-calendar" };

export interface IliasCalendarOptions {
  /** Last day to read (the feed itself only reaches a few months ahead). */
  until: IsoDate;
}

const TARGET = /\/goto\.php\/([a-z]+)\/(\d+)(?:[/?#]|$)/;
const SUFFIX = /\s*\(([^()]*)\)\s*$/;
const SUBMISSION = ["abgabetermin", "abgabe", "abgabefrist", "deadline", "submission deadline", "submission"];
const WINDOW = /\s*\((beginn|ende) der anmeldung\)\s*$/i;

/** The ILIAS object an event links to: `{ type: "exc", ref: "9001" }`. ILIAS 10 writes only the `goto.php/<type>/<ref>` form. */
export function iliasTarget(url: string): { type: string; ref: string } | null {
  const match = TARGET.exec(url);
  return match?.[1] && match[2] ? { type: match[1], ref: match[2] } : null;
}

/** The kind from the title's last bracket, and the title without it. */
export function deadlineKind(summary: string): { kind: IliasDeadlineKind; title: string } | null {
  const match = SUFFIX.exec(summary);
  if (!match) return null;
  const suffix = (match[1] ?? "").trim().toLowerCase();
  const title = summary.slice(0, match.index).trim();
  if (suffix.includes("feedback")) return { kind: "feedback", title };
  return SUBMISSION.includes(suffix) ? { kind: "submission", title } : null;
}

export function iliasCalendar(text: string, options: IliasCalendarOptions): IliasCalendarResult {
  const calendar = parseIcs(text);
  if (calendar.kind !== "calendar") return calendar;
  const expansion = expandCalendar(calendar, { until: options.until });
  const counts: IliasCalendarCounts = { deadlines: 0, unknownKind: 0, allDay: 0, cancelled: 0, windows: 0, entries: 0 };
  const deadlines: IliasDeadline[] = [];
  const windows = new Map<string, IliasGroupWindow>();
  const entries: IliasCalendarEntry[] = [];

  for (const occurrence of expansion.occurrences) {
    const target = iliasTarget(occurrence.event.url);
    const summary = occurrence.event.summary.trim();
    const text = passwordFree(occurrence.event.description);
    const description = text ? { description: text } : {};
    const window = target?.type === "grp" ? WINDOW.exec(summary) : null;
    if (target && window) {
      const pair = windows.get(target.ref) ?? {
        ref: target.ref,
        title: summary.slice(0, window.index).trim(),
        url: `${ILIAS_ORIGIN}/goto.php/grp/${target.ref}`,
      };
      const minute = occurrence.startMinute ?? undefined;
      const opens = window[1]?.toLowerCase() === "beginn";
      windows.set(target.ref, {
        ...pair,
        ...description,
        ...(opens ? { from: occurrence.date, ...(minute !== undefined ? { fromMinute: minute } : {}) } : {}),
        ...(opens ? {} : { until: occurrence.date, ...(minute !== undefined ? { untilMinute: minute } : {}) }),
      });
      continue;
    }
    if (target?.type !== "exc") {
      entries.push({
        type: target?.type ?? null,
        ref: target?.ref ?? null,
        title: summary,
        date: occurrence.date,
        startMinute: occurrence.startMinute,
        endDate: occurrence.endDate,
        endMinute: occurrence.endMinute,
        location: occurrence.event.location.trim(),
        ...description,
        url: target ? `${ILIAS_ORIGIN}/goto.php/${target.type}/${target.ref}` : null,
        cancelled: occurrence.cancelled,
      });
      continue;
    }
    const known = deadlineKind(occurrence.event.summary);
    const kind = known ?? { kind: "other" as const, title: occurrence.event.summary.trim() };
    counts.deadlines++;
    if (!known) counts.unknownKind++;
    if (occurrence.startMinute === null) counts.allDay++;
    if (occurrence.cancelled) counts.cancelled++;
    // ILIAS writes a deadline at the end of a day as 00:00 of the next one; an all-day deadline ends with its day.
    const midnight = occurrence.startMinute === 0;
    deadlines.push({
      ref: target.ref,
      kind: kind.kind,
      title: kind.title,
      date: midnight ? addDays(occurrence.date, -1) : occurrence.date,
      minute: midnight || occurrence.startMinute === null ? 1440 : occurrence.startMinute,
      url: `${ILIAS_ORIGIN}/goto.php/exc/${target.ref}`,
      ...description,
      cancelled: occurrence.cancelled,
    });
  }
  counts.windows = windows.size;
  counts.entries = entries.length;
  return {
    kind: "calendar",
    deadlines,
    windows: [...windows.values()],
    entries,
    counts,
    complete: calendar.complete,
    warnings: expansion.warnings,
  };
}
