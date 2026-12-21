/**
 * The learning log between devices (docs/sync.md › Files): each device writes the events it brought into the log, one file per
 * month (`learning-2026-11.jsonl`, by the Berlin month of the event's time): `{"v":1}` on the first line, then one event per line.
 * Events never change or go, so a month's file only grows, and once the month is over it stays as it is. Another device's file
 * is untrusted: each line goes through `decodeEvent`, and a line that isn't an event is skipped and counted; one whose event
 * differs from it in a key or value (a field this app doesn't know dropped, a value clamped, a default added) is kept and
 * counted as altered: the file isn't what this app would write of those events. A later format that older apps can still read
 * keeps `v` 1 and only adds; one they can't read raises it, as the state file's does.
 */
import { decodeEvent, sortEvents, type LearningEvent } from "../learning/events";
import { berlinToUtc, toBerlin } from "../time/berlin";
import { isoFromParts } from "../time/isoDate";

const EVENT_FILE = /^learning-(\d{4})-(\d{2})\.jsonl$/;
const EVENT_FILE_VERSION = 1;

/** The month an event belongs to, `2026-11`. */
export const eventMonth = (t: number): string => toBerlin(t).date.slice(0, 7);

export const eventFileName = (month: string): string => `learning-${month}.jsonl`;

/** The instants a month's file covers: from the month's first Berlin midnight up to the next month's. */
export function eventMonthSpan(month: string): { from: number; to: number } {
  const year = Number(month.slice(0, 4));
  const number = Number(month.slice(5, 7));
  const next = number === 12 ? isoFromParts(year + 1, 1, 1) : isoFromParts(year, number + 1, 1);
  return { from: berlinToUtc(isoFromParts(year, number, 1), 0), to: berlinToUtc(next, 0) };
}

/** The month of an event file's name, or null for any other name. */
export function monthOfEventFile(name: string): string | null {
  const match = EVENT_FILE.exec(name);
  return match ? `${match[1]}-${match[2]}` : null;
}

export type DecodedEventFile =
  | { kind: "ok"; events: LearningEvent[]; skipped: number; altered: number }
  /** Not an event file (damaged, cut off, without its first line). */
  | { kind: "unreadable" }
  /** Written by an app that changed the format; only a newer app reads it. */
  | { kind: "newer"; version: number };

export function encodeEventFile(events: readonly LearningEvent[]): string {
  return `{"v":${EVENT_FILE_VERSION}}\n${sortEvents(events)
    .map((event) => `${JSON.stringify(event)}\n`)
    .join("")}`;
}

export function decodeEventFile(text: string): DecodedEventFile {
  const [first, ...lines] = text.split("\n").filter((line) => line.trim() !== "");
  const version = versionOf(first);
  if (version === null) return { kind: "unreadable" };
  if (version > EVENT_FILE_VERSION) return { kind: "newer", version };
  const events: LearningEvent[] = [];
  let skipped = 0;
  let altered = 0;
  for (const line of lines) {
    let value: unknown;
    try {
      value = JSON.parse(line);
    } catch {
      skipped++;
      continue;
    }
    const decoded = decodeEvent(value);
    if (!decoded.ok) {
      skipped++;
      continue;
    }
    events.push(decoded.event);
    if (!sameFields(decoded.event, value)) altered++;
  }
  return { kind: "ok", events, skipped, altered };
}

/** The event has exactly the line's keys, each with the line's value (events are flat). */
function sameFields(event: LearningEvent, line: unknown): boolean {
  const raw = line as Record<string, unknown>;
  const keys = Object.keys(raw);
  return (
    keys.length === Object.keys(event).length &&
    keys.every((key) => Object.is((event as unknown as Record<string, unknown>)[key], raw[key]))
  );
}

/** The format of the file's first line, `{"v":1}`; null when it isn't one. */
function versionOf(line: string | undefined): number | null {
  if (line === undefined) return null;
  let header: unknown;
  try {
    header = JSON.parse(line);
  } catch {
    return null;
  }
  if (typeof header !== "object" || header === null || Array.isArray(header)) return null;
  const version = (header as Record<string, unknown>).v;
  return typeof version === "number" && Number.isSafeInteger(version) && version >= 1 ? version : null;
}
