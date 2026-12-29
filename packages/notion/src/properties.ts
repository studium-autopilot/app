/** Notion's property values from the sync's plain ones, and back. */
import type { IsoDate } from "@studium-autopilot/core";
import { isJson, type Json } from "./client";
import type { When } from "./model";

/** Notion's limits: one piece of a text, and how many pieces a text may have. */
const MAX_TEXT = 2000;
const MAX_PIECES = 100;
const MAX_URL = 2000;

const MAX_OPTION = 100;

/** An option's name as Notion takes it: no comma, 100 characters. */
export const optionOf = (name: string): string => name.replace(/\s*,\s*/g, " ").slice(0, MAX_OPTION);

/** A text in as many pieces as Notion needs; a sign outside the basic plane (an emoji) is never cut in two. */
function text(content: string): Json[] {
  const pieces: Json[] = [];
  for (let from = 0; from < content.length && pieces.length < MAX_PIECES;) {
    let to = Math.min(from + MAX_TEXT, content.length);
    if (to < content.length && /[\uD800-\uDBFF]/.test(content.charAt(to - 1))) to--;
    pieces.push({ type: "text", text: { content: content.slice(from, to) } });
    from = to;
  }
  return pieces;
}
/** A title as Notion gives it back: without space around it, and no longer than it can hold. */
export const titleOf = (title: string): string => title.slice(0, (MAX_TEXT - 1) * MAX_PIECES).trim();

const clock = (minute: number) =>
  `${String(Math.floor(minute / 60)).padStart(2, "0")}:${String(minute % 60).padStart(2, "0")}:00`;

/** Notion takes hours with a time zone's name, so summer time is its business; a day alone takes none. */
function dateValue(when: When | null): Json {
  if (when === null) return { date: null };
  const { date, endDate, start, end } = when;
  // 24:00 ("bis Mitternacht") is no hour Notion knows; the day's last minute is.
  const at = (day: IsoDate, minute: number) => `${day}T${clock(Math.min(minute, 23 * 60 + 59))}`;
  if (start === undefined)
    return { date: { start: date, ...(endDate !== undefined && endDate > date ? { end: endDate } : {}) } };
  const last = endDate ?? date;
  const ends = end !== undefined && (last > date || end > start);
  return {
    date: { start: at(date, start), ...(ends ? { end: at(last, end) } : {}), time_zone: "Europe/Berlin" },
  };
}

export const value = {
  title: (content: string): Json => ({ title: text(content) }),
  text: (content: string | undefined): Json => ({ rich_text: text(content ?? "") }),
  date: dateValue,
  select: (name: string | undefined): Json => ({ select: name === undefined ? null : { name: optionOf(name) } }),
  checkbox: (checked: boolean): Json => ({ checkbox: checked }),
  url: (url: string | undefined): Json => ({
    url: url !== undefined && /^https?:\/\//.test(url) && url.length <= MAX_URL ? url : null,
  }),
  file: (upload: string, name: string): Json => ({
    files: [{ type: "file_upload", file_upload: { id: upload }, name: name.slice(0, MAX_OPTION) }],
  }),
};

const plain = (list: unknown): string =>
  Array.isArray(list)
    ? list.map((part) => (isJson(part) && typeof part.plain_text === "string" ? part.plain_text : "")).join("")
    : "";

/** What a page's property holds, read from Notion's answer; undefined where it isn't there. */
export const read = {
  /** "2026-11-12T10:15|2026-11-12T11:45": when a date starts and ends, to the minute and without its time zone. */
  span: (property: Json | undefined): string => {
    const date = isJson(property?.date) ? property.date : {};
    return [date.start, date.end].map((at) => (typeof at === "string" ? at.slice(0, 16) : "")).join("|");
  },
  text: (property: Json | undefined): string => plain(property?.title ?? property?.rich_text).trim(),
  checkbox: (property: Json | undefined): boolean => property?.checkbox === true,
  day: (property: Json | undefined): IsoDate | undefined => {
    const start = isJson(property?.date) ? property.date.start : undefined;
    return typeof start === "string" && /^\d{4}-\d{2}-\d{2}/.test(start) ? (start.slice(0, 10) as IsoDate) : undefined;
  },
  url: (property: Json | undefined): string | null => (typeof property?.url === "string" ? property.url : null),
  option: (property: Json | undefined): string | undefined =>
    isJson(property?.select) && typeof property.select.name === "string" ? property.select.name : undefined,
};
