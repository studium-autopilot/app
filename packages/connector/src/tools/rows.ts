/**
 * Rows as agents get them, shared by the tools: snake_case, times as `HH:MM`, empty and false fields left out (they cost tokens
 * and say nothing), and the pieces the output schemas are built from.
 */
import type { AgentChange, AgentDate, AgentLesson, AgentSlot, ModuleCode } from "@studium-autopilot/core";
import { asOf } from "../asOf";
import { clock, instant, weekdayOf } from "../format";
import { cleanJson } from "../sanitize";
import type { SnapshotRecord } from "../store";
import { TITLES } from "../text";
import type { Json } from "./result";

export const S = { type: "string" } as const;
export const I = { type: "integer" } as const;
export const B = { type: "boolean" } as const;
export const O = { type: "object" } as const;
export const A = { type: "array" } as const;
/**
 * An output schema: the top-level fields and their types. Rows stay `object` and `array`: every nested field would cost each
 * agent bytes on every session, and a stricter schema gives a strict client more to reject.
 */
export const output = (properties: Record<string, unknown>, required: readonly string[]) => ({
  type: "object",
  properties,
  required,
});

/** Leaves out undefined, false and empty arrays. */
export function compact(row: Record<string, unknown>): Json {
  return Object.fromEntries(
    Object.entries(row).filter(
      ([, value]) => value !== undefined && value !== false && !(Array.isArray(value) && !value.length),
    ),
  );
}

/** A result's notes as one, none where none applies. */
export const noteOf = (...notes: readonly (string | undefined)[]): string | undefined =>
  notes.filter((note) => note !== undefined).join(" ") || undefined;

/** A personal result: `as_of` first, every text cleaned (`sanitize.ts`). */
export const personal = (record: SnapshotRecord, now: number, body: Json): Json => ({
  as_of: asOf(record, now),
  ...cleanJson(body),
});

/** A public result: the central data's time instead of a student's. */
export const central = (fetchedAt: number, body: Json): Json => ({
  as_of: { source: "central", fetched: instant(fetchedAt) },
  ...cleanJson(body),
});

type Names = (code: ModuleCode | undefined) => string | undefined;

export function lessonRow(lesson: AgentLesson, names: Names): Json {
  return compact({
    date: lesson.date,
    weekday: weekdayOf(lesson.date),
    start: clock(lesson.start),
    end: clock(lesson.end),
    module: lesson.module,
    module_name: names(lesson.module),
    kind: lesson.kind,
    title: lesson.title,
    group: lesson.group,
    room: lesson.room,
    online: lesson.online,
    status: lesson.status,
    usual: lesson.usual
      ? compact({ room: lesson.usual.room, start: clock(lesson.usual.start), end: clock(lesson.usual.end) })
      : undefined,
    cancelled_by: lesson.cancelledBy,
    unofficial: lesson.unofficial
      ? compact({
          status: lesson.unofficial.status,
          start: lesson.unofficial.start === undefined ? undefined : clock(lesson.unofficial.start),
          end: lesson.unofficial.end === undefined ? undefined : clock(lesson.unofficial.end),
          room: lesson.unofficial.room,
        })
      : undefined,
    source: lesson.source,
    link: lesson.link,
  });
}

const slotRow = (slot: AgentSlot) =>
  compact({ start: clock(slot.start), end: clock(slot.end), room: slot.room, cancelled: slot.cancelled });

export function changeRow(change: AgentChange): Json {
  return compact({
    kind: change.kind,
    date: change.date,
    weekday: weekdayOf(change.date),
    module: change.module,
    title: change.title,
    course_kind: change.courseKind,
    before: change.before ? slotRow(change.before) : undefined,
    after: slotRow(change.after),
  });
}

/** A date's title as the app names it: a peer-feedback deadline apart from the submission it shares a title with. */
export const dateTitle = (row: AgentDate): string => (row.peerFeedback ? TITLES.peerFeedback(row.title) : row.title);

export function dateRow(row: AgentDate): Json {
  const window = row.registration;
  return compact({
    id: row.id,
    kind: row.kind,
    title: dateTitle(row),
    date: row.date,
    end_date: row.endDate,
    start: row.start === undefined ? undefined : clock(row.start),
    end: row.end === undefined ? undefined : clock(row.end),
    place: row.place,
    module: row.module,
    source: row.source,
    estimated: row.estimated,
    unofficial: row.unofficial,
    done: row.done,
    registration: window
      ? compact({
          opens: window.opens,
          opens_at: window.opensAt === undefined ? undefined : clock(window.opensAt),
          closes: window.closes,
          closes_at: window.closesAt === undefined ? undefined : clock(window.closesAt),
          phase: window.phase,
          registered: window.registered,
        })
      : undefined,
    exam: row.exam ? compact({ sitting: row.exam.sitting, interim_test: row.exam.interimTest }) : undefined,
    info: row.info,
    link: row.link,
  });
}

/** The day a date is due on: the end of a span, the closing day of a window. */
export function dueDay(row: AgentDate): string {
  return row.registration?.closes ?? row.endDate ?? row.date;
}

/** The days a row touches, for range filters: a registration window from opening to closing. */
export function span(row: AgentDate): { first: string; last: string } {
  const first = row.registration?.opens ?? row.date;
  return { first, last: row.registration?.closes ?? row.endDate ?? row.date };
}
