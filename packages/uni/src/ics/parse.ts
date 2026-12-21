/**
 * An iCalendar file → its events and time zones. Only what the two producers (the ILIAS calendar feed, the Alma timetable)
 * write; a property that would change dates and isn't read here (RDATE, DURATION, EXRULE, RANGE) is a warning, never a silent
 * gap. Other properties don't affect dates and are skipped.
 */
import { isIsoDate, isoFromParts, type IsoDate } from "@studium-autopilot/core";
import { contentLines, firstTextItem, unescapeText, type ContentLine } from "./lexer";

export type IcsZone = { kind: "utc" } | { kind: "floating" } | { kind: "tzid"; tzid: string };

/** A DATE (`minute` null) or DATE-TIME value as written, in its own zone. */
export interface IcsDateTime {
  date: IsoDate;
  minute: number | null;
  zone: IcsZone;
}

export interface IcsEvent {
  uid: string;
  summary: string;
  location: string;
  url: string;
  /** Upper case, e.g. CONFIRMED or CANCELLED; "" when absent. */
  status: string;
  /** The first CATEGORIES value ("Vorlesung" in Alma's feed), "" when absent. */
  category: string;
  /** The event's own text ("Übungsteil zur Vorlesung …" in Alma's feed), "" when absent. */
  description: string;
  start?: IcsDateTime;
  end?: IcsDateTime;
  rrule?: string;
  exdates: IcsDateTime[];
  recurrenceId?: IcsDateTime;
}

/** One STANDARD or DAYLIGHT part of a VTIMEZONE: from `start` (local time) on, the offset is `offsetMinutes`. */
export interface IcsObservance {
  start: { date: IsoDate; minute: number };
  offsetMinutes: number;
  rrule?: string;
  rdates: IcsDateTime[];
}

export interface IcsTimezone {
  tzid: string;
  observances: IcsObservance[];
}

export type IcsWarningCode =
  | "unknown-timezone"
  | "unsupported-rule"
  | "unsupported-property"
  | "invalid-value"
  | "missing-start";

/** `detail` names a property or rule part, never content (titles may hold passwords). */
export interface IcsWarning {
  code: IcsWarningCode;
  uid?: string;
  detail?: string;
}

export type IcsParse =
  | {
      kind: "calendar";
      events: IcsEvent[];
      timezones: ReadonlyMap<string, IcsTimezone>;
      /** END:VCALENDAR was there: a cut-off download must not count as "these deadlines are gone". */
      complete: boolean;
      warnings: IcsWarning[];
    }
  | { kind: "not-calendar" };

interface Component {
  name: string;
  lines: ContentLine[];
  children: Component[];
}

const UNSUPPORTED = ["RDATE", "DURATION", "EXRULE"];

export function parseIcs(text: string): IcsParse {
  const root: Component = { name: "", lines: [], children: [] };
  const stack: Component[] = [root];
  let complete = false;
  for (const line of contentLines(text)) {
    const current = stack[stack.length - 1] ?? root;
    if (line.name === "BEGIN") {
      const child: Component = { name: line.value.trim().toUpperCase(), lines: [], children: [] };
      current.children.push(child);
      stack.push(child);
    } else if (line.name === "END") {
      const name = line.value.trim().toUpperCase();
      if (name === "VCALENDAR") complete = true;
      // Close up to the matching component; a stray END is ignored.
      const index = stack.map((c) => c.name).lastIndexOf(name);
      if (index > 0) stack.length = index;
    } else current.lines.push(line);
  }
  const calendar = root.children.find((c) => c.name === "VCALENDAR");
  if (!calendar) return { kind: "not-calendar" };

  const warnings: IcsWarning[] = [];
  const events = calendar.children.filter((c) => c.name === "VEVENT").map((c) => readEvent(c, warnings));
  const timezones = new Map<string, IcsTimezone>();
  for (const zone of calendar.children.filter((c) => c.name === "VTIMEZONE")) {
    const read = readTimezone(zone);
    if (read) timezones.set(read.tzid, read);
  }
  return { kind: "calendar", events, timezones, complete, warnings };
}

function readEvent(component: Component, warnings: IcsWarning[]): IcsEvent {
  const event: IcsEvent = {
    uid: "",
    summary: "",
    location: "",
    url: "",
    status: "",
    category: "",
    description: "",
    exdates: [],
  };
  const warn = (code: IcsWarningCode, detail: string) =>
    warnings.push({ code, ...(event.uid ? { uid: event.uid } : {}), detail });
  const one = (line: ContentLine) => {
    const value = dateTime(line);
    if (!value) warn("invalid-value", line.name);
    return value ?? undefined;
  };
  // UID first, so every warning of the event names it.
  event.uid = component.lines.find((line) => line.name === "UID")?.value.trim() ?? "";
  for (const line of component.lines) {
    switch (line.name) {
      case "SUMMARY":
        event.summary = unescapeText(line.value).trim();
        break;
      case "LOCATION":
        event.location = unescapeText(line.value).trim();
        break;
      case "DESCRIPTION":
        event.description = unescapeText(line.value).trim();
        break;
      case "URL":
        event.url = line.value.trim();
        break;
      case "STATUS":
        event.status = line.value.trim().toUpperCase();
        break;
      case "CATEGORIES":
        if (!event.category) event.category = firstTextItem(line.value).trim();
        break;
      case "DTSTART": {
        const v = one(line);
        if (v) event.start = v;
        break;
      }
      case "DTEND": {
        const v = one(line);
        if (v) event.end = v;
        break;
      }
      case "RECURRENCE-ID": {
        const v = one(line);
        if (v) event.recurrenceId = v;
        if (line.params.RANGE) warn("unsupported-property", "RANGE");
        break;
      }
      case "RRULE":
        event.rrule = line.value.trim();
        break;
      case "EXDATE":
        event.exdates.push(...dateList(line, () => warn("invalid-value", "EXDATE")));
        break;
      default:
        if (UNSUPPORTED.includes(line.name)) warn("unsupported-property", line.name);
    }
  }
  return event;
}

function readTimezone(component: Component): IcsTimezone | null {
  const tzid = component.lines.find((l) => l.name === "TZID")?.value.trim();
  if (!tzid) return null;
  const observances: IcsObservance[] = [];
  for (const part of component.children.filter((c) => c.name === "STANDARD" || c.name === "DAYLIGHT")) {
    const startLine = part.lines.find((l) => l.name === "DTSTART");
    const start = startLine ? dateTime(startLine) : null;
    const offset = utcOffsetMinutes(part.lines.find((l) => l.name === "TZOFFSETTO")?.value ?? "");
    if (!start || start.minute === null || offset === null) return null;
    const rrule = part.lines.find((l) => l.name === "RRULE")?.value.trim();
    const rdates = part.lines.filter((l) => l.name === "RDATE").flatMap((l) => dateList(l, () => undefined));
    observances.push({
      start: { date: start.date, minute: start.minute },
      offsetMinutes: offset,
      ...(rrule ? { rrule } : {}),
      rdates,
    });
  }
  return observances.length ? { tzid: normaliseTzid(tzid), observances } : null;
}

const DATE_VALUE = /^(\d{4})(\d{2})(\d{2})(?:[Tt](\d{2})(\d{2})(\d{2})?([Zz])?)?$/;

/** A DATE or DATE-TIME value; the zone comes from a trailing Z or the TZID parameter. */
export function parseDateValue(value: string, tzid: string | undefined, dateOnly: boolean): IcsDateTime | null {
  const match = DATE_VALUE.exec(value.trim());
  if (!match) return null;
  const date = isoFromParts(Number(match[1]), Number(match[2]), Number(match[3]));
  if (!isIsoDate(date)) return null;
  if (match[4] === undefined || dateOnly) return { date, minute: null, zone: { kind: "floating" } };
  const hours = Number(match[4]);
  const minutes = Number(match[5]);
  if (hours > 23 || minutes > 59) return null;
  const zone: IcsZone = match[7]
    ? { kind: "utc" }
    : tzid
      ? { kind: "tzid", tzid: normaliseTzid(tzid) }
      : { kind: "floating" };
  return { date, minute: hours * 60 + minutes, zone };
}

function dateTime(line: ContentLine): IcsDateTime | null {
  return parseDateValue(line.value, line.params.TZID, line.params.VALUE?.toUpperCase() === "DATE");
}

function dateList(line: ContentLine, invalid: () => void): IcsDateTime[] {
  const out: IcsDateTime[] = [];
  for (const part of line.value.split(",")) {
    const value = parseDateValue(part, line.params.TZID, line.params.VALUE?.toUpperCase() === "DATE");
    if (value) out.push(value);
    else invalid();
  }
  return out;
}

/** Some producers write `TZID=/Europe/Berlin` (a "globally unique" prefix). */
function normaliseTzid(tzid: string): string {
  return tzid.trim().replace(/^\/+/, "");
}

function utcOffsetMinutes(value: string): number | null {
  const match = /^([+-])(\d{2})(\d{2})(\d{2})?$/.exec(value.trim());
  if (!match) return null;
  const minutes = Number(match[2]) * 60 + Number(match[3]);
  return match[1] === "-" ? -minutes : minutes;
}
