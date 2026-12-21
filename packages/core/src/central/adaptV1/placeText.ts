/**
 * v1 has no time fields in practice: the export writes times and registration windows into `ort`, as parts joined by " · "
 * ("ab 16:00 · bis 25.10., 23:59 · ILIAS-Kurs B180"). This reads them back. Only colon times count, so "06.11." is never a time.
 * A v2 of the contract would replace this with real fields.
 */
import { parseClock } from "../../time/berlin";
import { daysBetween, isIsoDate, isoFromParts, type IsoDate } from "../../time/isoDate";

export interface PlaceParts {
  /** The first time or span ("10:00–12:00", "ab 17:00", or a lone "bis 12:00"). */
  startMinute?: number;
  endMinute?: number;
  /** The start came from "ab HH:MM": something opens then. */
  opens: boolean;
  /** "bis HH:MM" without a date: the time of a deadline on the event's day. */
  closesMinute?: number;
  /** "bis DD.MM.[YYYY][, HH:MM]": the last day of a window that starts on the event's day. */
  until?: { date: IsoDate; minute?: number };
  /** "Anmeldung bis DD.MM." anywhere in the text. */
  registrationUntil?: { date: IsoDate; minute?: number };
  /** What is left: the place and notes, parts joined by " · ". */
  place?: string;
}

const TIME = String.raw`(?:[01]?\d|2[0-3]):[0-5]\d|24:00`;
const DATE = String.raw`(\d{1,2})\.(\d{1,2})\.(\d{4}|\d{2})?`;
const TIME_PART = new RegExp(String.raw`^(ab\s+)?(${TIME})(?:\s*[–-]\s*(${TIME}))?(?![\d:])(?:\s*Uhr)?(.*)$`, "i");
const CLOSES = new RegExp(String.raw`^bis\s+(${TIME})(?:\s*Uhr)?$`, "i");
const UNTIL = new RegExp(String.raw`^bis\s+${DATE}(?:,?\s*(${TIME}))?(?:\s*Uhr)?$`, "i");
const REGISTRATION_UNTIL = new RegExp(String.raw`\banmeldung\s+(?:\S+\s+)?bis\s+${DATE}(?:,?\s*(${TIME}))?`, "i");
/** "(s.t.)", "(c.t.)", "(16 c.t.)": the time already says it. */
const ACADEMIC_QUARTER = /^\((?:\d{1,2}\s*)?[cs]\.\s?t\.\)$/i;

export function parsePlace(text: string, eventDate: IsoDate): PlaceParts {
  const out: PlaceParts = { opens: false };
  const rest: string[] = [];
  let timeTaken = false;
  for (const raw of text.split(" · ")) {
    const part = raw.trim();
    if (!part) continue;
    const time = timeTaken ? null : TIME_PART.exec(part);
    if (time) {
      timeTaken = true;
      const start = parseClock(time[2] ?? "");
      if (start !== null) out.startMinute = start;
      const end = time[3] ? parseClock(time[3]) : null;
      if (end !== null && out.startMinute !== undefined && end > out.startMinute) out.endMinute = end;
      out.opens = Boolean(time[1]);
      const tail = (time[4] ?? "").replace(/^[\s,;]+/, "").trim();
      if (ACADEMIC_QUARTER.test(tail)) continue;
      // A remark in brackets belongs to the time ("(Einlass)", "(Mo) und 12:15–13:45 (Di)"): the part stays as written.
      if (tail.startsWith("(")) rest.push(part);
      else if (tail) rest.push(tail);
      continue;
    }
    const closes = CLOSES.exec(part);
    if (closes && out.closesMinute === undefined) {
      const closed = parseClock(closes[1] ?? "");
      if (closed !== null) out.closesMinute = closed;
      continue;
    }
    const until = UNTIL.exec(part);
    const untilDate = until ? dayNear(until[1], until[2], until[3], eventDate, true) : null;
    if (until && untilDate && !out.until) {
      const minute = until[4] ? parseClock(until[4]) : null;
      out.until = minute === null ? { date: untilDate } : { date: untilDate, minute };
      continue;
    }
    const registration = REGISTRATION_UNTIL.exec(part);
    const registrationDate = registration
      ? dayNear(registration[1], registration[2], registration[3], eventDate)
      : null;
    if (registration && registrationDate && !out.registrationUntil) {
      const minute = registration[4] ? parseClock(registration[4]) : null;
      out.registrationUntil = minute === null ? { date: registrationDate } : { date: registrationDate, minute };
    }
    rest.push(part);
  }
  if (out.startMinute === undefined && out.closesMinute !== undefined) out.startMinute = out.closesMinute;
  if (rest.length) out.place = rest.join(" · ");
  return out;
}

/**
 * "25.10." → the 25 October nearest to `around` (the year before, of or after it); with `onOrAfter` the first one from `around`
 * on, since a window that opens on the event's day ends after it ("bis 22.01." from 24.12. is January of the next year). An
 * explicit year wins; "26" means 2026.
 */
export function dayNear(
  day: string | undefined,
  month: string | undefined,
  year: string | undefined,
  around: IsoDate,
  onOrAfter = false,
): IsoDate | null {
  const d = Number(day);
  const m = Number(month);
  if (year) {
    const date = isoFromParts(year.length === 2 ? 2000 + Number(year) : Number(year), m, d);
    return isIsoDate(date) ? date : null;
  }
  const base = Number(around.slice(0, 4));
  const candidates = [base - 1, base, base + 1]
    .map((y) => isoFromParts(y, m, d))
    .filter((date) => isIsoDate(date) && (!onOrAfter || date >= around));
  let best: IsoDate | null = null;
  for (const date of candidates) {
    if (best === null || Math.abs(daysBetween(around, date)) < Math.abs(daysBetween(around, best))) best = date;
  }
  return best;
}
