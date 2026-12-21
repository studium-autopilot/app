/**
 * Values ILIAS shows as text: dates ("12. Okt 2026, 09:31", "12.10.2026", "Heute, 10:15", "Gestern"), sizes ("1.11 MB", decimal
 * point and 1000 steps as measured on Ovidius) and session titles. ILIAS shows Berlin wall time; "Heute/Gestern/Morgen" are
 * resolved against the Berlin date the caller passes in, never the device's. "2026-10-12" is read too: the stable session title
 * the crawl stores starts with it.
 */
import { addDays, daysInMonth, isoFromParts, type IsoDate } from "@studium-autopilot/core";

export interface IliasDateTime {
  date: IsoDate;
  /** Minutes after midnight, or null when only the day is shown. */
  minute: number | null;
}

const MONTHS: Readonly<Record<string, number>> = {
  jan: 1,
  feb: 2,
  mär: 3,
  mae: 3,
  mrz: 3,
  mar: 3,
  apr: 4,
  mai: 5,
  may: 5,
  jun: 6,
  jul: 7,
  aug: 8,
  sep: 9,
  okt: 10,
  oct: 10,
  nov: 11,
  dez: 12,
  dec: 12,
};
const RELATIVE: Readonly<Record<string, number>> = {
  heute: 0,
  today: 0,
  gestern: -1,
  yesterday: -1,
  morgen: 1,
  tomorrow: 1,
};
const DAY_PATTERN =
  /^\s*(?:(heute|today|gestern|yesterday|morgen|tomorrow)|(\d{1,2})\.\s*([A-Za-zÄÖÜäöü]{3,})\.?\s+(\d{4})|(\d{1,2})\.(\d{1,2})\.(\d{4})|(\d{4})-(\d{2})-(\d{2}))/i;
const TIME_PATTERN = /^,?\s*(\d{1,2}):(\d{2})\b/;
/** A property or title; longer text isn't a date, and the bound keeps the scan linear on hostile input. */
const DATE_SCAN_MAX = 500;
const SIZE_SCAN_MAX = 200;

function validDay(year: number, month: number, day: number): boolean {
  return year >= 1990 && year <= 2100 && month >= 1 && month <= 12 && day >= 1 && day <= daysInMonth(year, month);
}

/** The day at the start of `text` and what follows it; "Heute" and its kin need `today`. */
function readDay(text: string, today: IsoDate | null): { date: IsoDate; rest: string } | null {
  const match = DAY_PATTERN.exec(text);
  if (!match) return null;
  let date: IsoDate;
  if (match[1]) {
    if (today === null) return null;
    date = addDays(today, RELATIVE[match[1].toLowerCase()] ?? 0);
  } else if (match[8]) {
    const [year, month, day] = [Number(match[8]), Number(match[9]), Number(match[10])];
    if (!validDay(year, month, day)) return null;
    date = isoFromParts(year, month, day);
  } else if (match[2]) {
    const month = MONTHS[(match[3] ?? "").toLowerCase().slice(0, 3)];
    const [year, day] = [Number(match[4]), Number(match[2])];
    if (!month || !validDay(year, month, day)) return null;
    date = isoFromParts(year, month, day);
  } else {
    const [year, month, day] = [Number(match[7]), Number(match[6]), Number(match[5])];
    if (!validDay(year, month, day)) return null;
    date = isoFromParts(year, month, day);
  }
  return { date, rest: text.slice(match.index + match[0].length) };
}

function readTime(text: string): { minute: number; rest: string } | null {
  const match = TIME_PATTERN.exec(text);
  if (!match) return null;
  const [hours, minutes] = [Number(match[1]), Number(match[2])];
  if (hours > 23 || minutes > 59) return null;
  return { minute: hours * 60 + minutes, rest: text.slice(match[0].length) };
}

/** The first date in `text` (at a word start), with the time right after it if there is one. */
export function parseIliasDate(text: string, today: IsoDate): IliasDateTime | null {
  const value = text.slice(0, DATE_SCAN_MAX).replace(/\s+/g, " ");
  const candidates = /(heute|today|gestern|yesterday|morgen|tomorrow|\d{1,2}\.)/gi;
  for (let match = candidates.exec(value); match; match = candidates.exec(value)) {
    const before = match.index > 0 ? value.charAt(match.index - 1) : " ";
    if (/[0-9A-Za-zÄÖÜäöüß.]/.test(before)) continue;
    const day = readDay(value.slice(match.index), today);
    if (!day) continue;
    return { date: day.date, minute: readTime(day.rest)?.minute ?? null };
  }
  return null;
}

/** A course's "Veranstaltungszeitraum" ("12. Okt 2026 - 5. Feb 2027", measured 09.11.2026): its first and last day, else null. */
export function parseIliasPeriod(text: string): { start: IsoDate; end: IsoDate } | null {
  const [from, to, ...more] = text.slice(0, DATE_SCAN_MAX).split(/\s+[-–]\s+/);
  if (from === undefined || to === undefined || more.length) return null;
  const start = readDay(from.trim(), null);
  const end = readDay(to.trim(), null);
  return start && end && start.rest.trim() === "" && start.date <= end.date
    ? { start: start.date, end: end.date }
    : null;
}

/** "1.11 MB", "345 KB", "1,5 GB", "12.345 Bytes" → bytes (ILIAS counts in steps of 1000), else null. */
export function parseIliasSize(text: string): number | null {
  const match = /(\d[\d.,]*)\s*(Bytes|Byte|B|KB|kB|KiB|MB|MiB|GB|GiB|TB)\b/.exec(text.slice(0, SIZE_SCAN_MAX));
  if (!match) return null;
  let digits = match[1] ?? "";
  const unit = (match[2] ?? "").toUpperCase();
  const isBytes = unit.startsWith("B");
  const point = digits.lastIndexOf(".");
  const comma = digits.lastIndexOf(",");
  if (point >= 0 && comma >= 0)
    digits = point > comma ? digits.replace(/,/g, "") : digits.replace(/\./g, "").replace(",", ".");
  else if (comma >= 0) digits = /,\d{3}$/.test(digits) && isBytes ? digits.replace(/,/g, "") : digits.replace(",", ".");
  else if (point >= 0 && /\.\d{3}$/.test(digits) && isBytes) digits = digits.replace(/\./g, "");
  const value = Number.parseFloat(digits);
  if (!(value >= 0)) return null;
  const factor = isBytes ? 1 : (({ K: 1e3, M: 1e6, G: 1e9, T: 1e12 } as Record<string, number>)[unit.charAt(0)] ?? 1);
  return Math.round(value * factor);
}

export interface SessionTitle {
  date: IsoDate;
  startMinute: number | null;
  /** For sessions over several days. */
  endDate: IsoDate | null;
  endMinute: number | null;
  /** The part after the date and time ("Vorlesung 1"), may be "". */
  title: string;
  /**
   * The ILIAS title with the date written as YYYY-MM-DD, as PFERD names session folders: "2026-10-12, 10:15 - 11:45: Vorlesung 1".
   * Stable, unlike the title itself, which ILIAS shows as "Heute, …" on the day.
   */
  stableTitle: string;
}

/**
 * "12. Okt 2026, 10:15 - 11:45: Vorlesung 1", "Heute, 14:15 - 15:45: Übung 1", "12. Okt 2026, 10:00 - 13. Okt 2026, 12:00: …", and
 * the stable title again. Without `today` a title starting with "Heute" isn't one; a stored stable title never does.
 */
export function parseSessionTitle(rawTitle: string, today: IsoDate | null): SessionTitle | null {
  const text = rawTitle.replace(/\s+/g, " ").trim();
  const day = readDay(text, today);
  if (!day) return null;
  let rest = day.rest;
  let startMinute: number | null = null;
  let endDate: IsoDate | null = null;
  let endMinute: number | null = null;
  // A relative end day ("Morgen") in the stable title, as the date it stands for: its words mean another day tomorrow.
  let relativeEnd: { at: number; length: number } | null = null;
  const range = /^,\s*(\d{1,2}:\d{2})\s*-\s*/.exec(rest);
  if (range) {
    startMinute = readTime(`, ${range[1] ?? ""}`)?.minute ?? null;
    rest = rest.slice(range[0].length);
    const second = readDay(rest, today);
    if (second) {
      endDate = second.date;
      if (!readDay(rest, null)) relativeEnd = { at: range[0].length, length: rest.length - second.rest.length };
      rest = second.rest.replace(/^,\s*/, "");
    }
    const end = /^(\d{1,2}:\d{2})/.exec(rest);
    if (end) {
      endMinute = readTime(`, ${end[1] ?? ""}`)?.minute ?? null;
      rest = rest.slice(end[0].length);
    }
  }
  const title = rest.replace(/^\s*:\s*/, "").trim();
  let timePart = day.rest.slice(0, day.rest.length - rest.length);
  if (relativeEnd && endDate)
    timePart = timePart.slice(0, relativeEnd.at) + endDate + timePart.slice(relativeEnd.at + relativeEnd.length);
  timePart = timePart.replace(/\s+$/, "");
  const prefix = day.date + timePart;
  return {
    date: day.date,
    startMinute,
    endDate,
    endMinute,
    title,
    stableTitle: title ? `${prefix}: ${title}` : prefix,
  };
}
