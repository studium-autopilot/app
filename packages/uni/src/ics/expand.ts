/**
 * Events → concrete occurrences in Berlin wall time. A recurring event yields DTSTART, then a date every INTERVAL weeks (counted
 * by COUNT, bounded by UNTIL, open rules stopped at the caller's `until`), minus EXDATEs; an event with the same UID and a
 * RECURRENCE-ID replaces one instance (or cancels it with STATUS:CANCELLED). Instances recur in the zone of DTSTART, so a weekly
 * 10:00 in Berlin stays 10:00 across the switch to winter time, while a weekly 08:00Z moves from 10:00 to 09:00. A floating
 * UNTIL is read in DTSTART's zone. One rule yields at most `MAX_INSTANCES` dates; past that it is reported, not run on.
 */
import { addDays, compareText, daysBetween, toBerlin, type IsoDate } from "@studium-autopilot/core";
import type { IcsDateTime, IcsEvent, IcsParse, IcsWarning } from "./parse";
import { parseRule } from "./rrule";
import { berlinOf, instantOf, isKnownZone, type Timezones } from "./zones";

export type OccurrenceOrigin = "single" | "rule" | "override";

export interface Occurrence {
  uid: string;
  /** The VEVENT the occurrence takes its summary, location and status from (the override where there is one). */
  event: IcsEvent;
  date: IsoDate;
  /** Null for all-day occurrences. */
  startMinute: number | null;
  endDate: IsoDate;
  endMinute: number | null;
  cancelled: boolean;
  origin: OccurrenceOrigin;
}

/** An instance removed by EXDATE: lets a timetable tell a cancelled date from a moved one. */
export interface ExcludedInstance {
  uid: string;
  date: IsoDate;
  startMinute: number | null;
}

export interface Expansion {
  occurrences: Occurrence[];
  excluded: ExcludedInstance[];
  warnings: IcsWarning[];
}

export interface ExpandOptions {
  /** Last Berlin day to produce (open rules run until here; nothing later is returned). */
  until: IsoDate;
}

type Calendar = Extract<IcsParse, { kind: "calendar" }>;

/** Far more than any timetable's term (a weekly course over 40 years); a rule past it is broken or hostile. */
export const MAX_INSTANCES = 2000;

export function expandCalendar(calendar: Calendar, options: ExpandOptions): Expansion {
  const out: Expansion = { occurrences: [], excluded: [], warnings: [...calendar.warnings] };
  const overrides = new Map<string, IcsEvent[]>();
  for (const event of calendar.events) {
    if (event.recurrenceId && event.uid) overrides.set(event.uid, [...(overrides.get(event.uid) ?? []), event]);
  }
  const masters = new Set<string>();
  for (const event of calendar.events) {
    if (event.recurrenceId && event.uid) continue;
    if (event.uid) masters.add(event.uid);
    expandEvent(event, overrides.get(event.uid) ?? [], calendar.timezones, options, out);
  }
  // Overrides without their series still happen.
  for (const [uid, list] of overrides)
    if (!masters.has(uid))
      for (const event of list) expandEvent(event, [], calendar.timezones, options, out, "override");
  out.occurrences.sort(
    (a, b) => compareText(a.date, b.date) || (a.startMinute ?? -1) - (b.startMinute ?? -1) || compareText(a.uid, b.uid),
  );
  return out;
}

function expandEvent(
  event: IcsEvent,
  overrides: readonly IcsEvent[],
  timezones: Timezones,
  options: ExpandOptions,
  out: Expansion,
  singleOrigin: OccurrenceOrigin = "single",
): void {
  const warn = (warning: Omit<IcsWarning, "uid">): void => {
    out.warnings.push({ ...warning, ...(event.uid ? { uid: event.uid } : {}) });
  };
  const start = event.start;
  if (!start) return warn({ code: "missing-start" });
  if (!isKnownZone(start.zone, timezones))
    return warn({ code: "unknown-timezone", detail: start.zone.kind === "tzid" ? start.zone.tzid : "" });

  const place = (value: IcsDateTime) => berlinOf(value, timezones);
  const dateOnly = start.minute === null;
  // An EXDATE or RECURRENCE-ID this can't place would silently not apply: say so.
  for (const value of [...event.exdates, ...overrides.flatMap((o) => (o.recurrenceId ? [o.recurrenceId] : []))]) {
    if (!isKnownZone(value.zone, timezones))
      warn({ code: "unknown-timezone", detail: value.zone.kind === "tzid" ? value.zone.tzid : "" });
  }
  const byKey = new Map(
    overrides.flatMap((o) => (o.recurrenceId ? [[keyOf(place(o.recurrenceId), dateOnly), o] as const] : [])),
  );
  const excluded = new Set(event.exdates.map((value) => keyOf(place(value), dateOnly || value.minute === null)));
  const excludedDays = new Set(event.exdates.filter((value) => value.minute === null).map((value) => value.date));
  const used = new Set<IcsEvent>();

  for (const value of instancesOf(event, start, timezones, options, warn)) {
    const placed = place(value);
    if (!placed || placed.date > options.until) continue;
    const key = keyOf(placed, dateOnly);
    if (excluded.has(key) || excludedDays.has(placed.date)) {
      out.excluded.push({ uid: event.uid, date: placed.date, startMinute: dateOnly ? null : placed.minute });
      continue;
    }
    const override = byKey.get(key);
    if (override) used.add(override);
    const occurrence = occurrenceOf(override ?? event, override ? (override.start ?? value) : value, event, timezones);
    if (occurrence)
      out.occurrences.push({ ...occurrence, origin: override ? "override" : event.rrule ? "rule" : singleOrigin });
  }
  for (const override of overrides) {
    if (used.has(override) || !override.start) continue;
    const occurrence = occurrenceOf(override, override.start, event, timezones);
    if (occurrence && occurrence.date <= options.until) out.occurrences.push({ ...occurrence, origin: "override" });
  }
}

/** DTSTART, then the rule's instances in DTSTART's zone; an unsupported rule keeps DTSTART alone. */
function instancesOf(
  event: IcsEvent,
  start: IcsDateTime,
  timezones: Timezones,
  options: ExpandOptions,
  warn: (warning: Omit<IcsWarning, "uid">) => void,
): IcsDateTime[] {
  const instances = [start];
  if (!event.rrule) return instances;
  const parsed = parseRule(event.rrule, start.date);
  if (!parsed.ok) {
    warn({ code: "unsupported-rule", detail: parsed.part });
    return instances;
  }
  const { interval, count, until } = parsed.rule;
  // A date-time UNTIL is an instant (Alma writes local time, RFC 5545 asks for UTC); a DATE includes its day.
  const untilZone = until?.zone.kind === "floating" ? start.zone : until?.zone;
  const untilInstant =
    until && untilZone && until.minute !== null && start.minute !== null
      ? instantOf(until.date, until.minute, untilZone, timezones)
      : null;
  for (let k = 1; count === undefined || k < count; k++) {
    if (k >= MAX_INSTANCES) {
      warn({ code: "unsupported-rule", detail: "instances" });
      break;
    }
    const value: IcsDateTime = { ...start, date: addDays(start.date, 7 * interval * k) };
    if (untilInstant !== null && start.minute !== null) {
      const instant = instantOf(value.date, start.minute, start.zone, timezones);
      if (instant === null || instant > untilInstant) break;
    } else if (until && value.date > until.date) break;
    const placed = berlinOf(value, timezones);
    if (!placed || placed.date > options.until) break;
    instances.push(value);
  }
  return instances;
}

function occurrenceOf(
  source: IcsEvent,
  at: IcsDateTime,
  master: IcsEvent,
  timezones: Timezones,
): Omit<Occurrence, "origin"> | null {
  const cancelled = source.status === "CANCELLED" || master.status === "CANCELLED";
  const base = { uid: master.uid, event: source, cancelled };
  if (at.minute === null) {
    // The event's own length, DTEND − DTSTART, for every instance; never measured from a later instance's date.
    const from = source.start?.minute === null ? source.start.date : at.date;
    const days = source.end && source.end.minute === null ? Math.max(1, daysBetween(from, source.end.date)) : 1;
    return { ...base, date: at.date, startMinute: null, endDate: addDays(at.date, days - 1), endMinute: null };
  }
  const startInstant = instantOf(at.date, at.minute, at.zone, timezones);
  if (startInstant === null) return null;
  const startBerlin = toBerlin(startInstant);
  const end = toBerlin(startInstant + durationMs(source, timezones));
  return { ...base, date: startBerlin.date, startMinute: startBerlin.minute, endDate: end.date, endMinute: end.minute };
}

/** DTEND − DTSTART as an exact duration (RFC 5545 applies it to every instance), else zero. */
function durationMs(event: IcsEvent, timezones: Timezones): number {
  const { start, end } = event;
  if (!start || !end || start.minute === null || end.minute === null) return 0;
  const a = instantOf(start.date, start.minute, start.zone, timezones);
  const b = instantOf(end.date, end.minute, end.zone, timezones);
  return a !== null && b !== null && b >= a ? b - a : 0;
}

function keyOf(placed: { date: IsoDate; minute: number } | null, dateOnly: boolean): string {
  if (!placed) return "";
  return dateOnly ? placed.date : `${placed.date} ${placed.minute}`;
}
