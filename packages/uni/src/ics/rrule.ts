/**
 * The recurrence rules timetables use: `FREQ=WEEKLY` with INTERVAL, COUNT and UNTIL, on DTSTART's weekday (Alma writes one
 * VEVENT per weekday of a course, `BYDAY` naming DTSTART's). Part names and values are case-insensitive; WKST changes nothing
 * for a single weekday. Any other rule or part is reported as unsupported rather than ignored, because ignoring it would produce
 * wrong dates.
 */
import { weekday, type IsoDate } from "@studium-autopilot/core";
import { parseDateValue, type IcsDateTime } from "./parse";

export interface RecurrenceRule {
  /** Weeks between two instances. */
  interval: number;
  count?: number;
  until?: IcsDateTime;
}

export type RuleParse = { ok: true; rule: RecurrenceRule } | { ok: false; part: string };

const DAYS = ["MO", "TU", "WE", "TH", "FR", "SA", "SU"];
const KNOWN = new Set(["FREQ", "INTERVAL", "COUNT", "UNTIL", "BYDAY", "WKST"]);

export function parseRule(text: string, start: IsoDate): RuleParse {
  const parts = new Map<string, string>();
  for (const piece of text.split(";")) {
    const eq = piece.indexOf("=");
    if (eq > 0) parts.set(piece.slice(0, eq).trim().toUpperCase(), piece.slice(eq + 1).trim());
  }
  const freq = parts.get("FREQ")?.toUpperCase();
  if (freq !== "WEEKLY") return { ok: false, part: `FREQ=${freq ?? ""}` };
  for (const name of parts.keys()) if (!KNOWN.has(name)) return { ok: false, part: name };

  const interval = parts.has("INTERVAL") ? Number(parts.get("INTERVAL")) : 1;
  if (!Number.isInteger(interval) || interval < 1) return { ok: false, part: "INTERVAL" };
  const rule: RecurrenceRule = { interval };
  if (parts.has("COUNT")) {
    const count = Number(parts.get("COUNT"));
    if (!Number.isInteger(count) || count < 1) return { ok: false, part: "COUNT" };
    rule.count = count;
  }
  const until = parts.get("UNTIL");
  if (until !== undefined) {
    const value = parseDateValue(until, undefined, false);
    if (!value) return { ok: false, part: "UNTIL" };
    rule.until = value;
  }
  const byDay = parts.get("BYDAY");
  if (byDay !== undefined && byDay.toUpperCase() !== DAYS[weekday(start) - 1]) return { ok: false, part: "BYDAY" };
  return { ok: true, rule };
}
