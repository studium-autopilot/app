/** Writing iCalendar text (RFC 5545): escaped values, lines folded at 75 octets, CRLF. */
import { utf8Length } from "./documents/bytes";

export function icsText(value: string): string {
  return value.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
}

function fold(line: string): string {
  if (utf8Length(line) <= 75) return line;
  const parts: string[] = [];
  let current = "";
  let limit = 75;
  for (const character of line) {
    if (utf8Length(current + character) > limit) {
      parts.push(current);
      current = "";
      limit = 74; // continuation lines start with a space
    }
    current += character;
  }
  parts.push(current);
  return parts.join("\r\n ");
}

/** A VCALENDAR: the producer's own header lines (VERSION, PRODID …), then the components, each a list of content lines. */
export function icsCalendar(header: readonly string[], components: readonly (readonly string[])[]): string {
  const lines = ["BEGIN:VCALENDAR", ...header, ...components.flat(), "END:VCALENDAR"];
  return `${lines.map(fold).join("\r\n")}\r\n`;
}

export const vevent = (lines: readonly string[]): string[] => ["BEGIN:VEVENT", ...lines, "END:VEVENT"];

/** Europe/Berlin with its summer-time rules. Both producers ship a full zone; the readers place Europe/Berlin themselves. */
export const BERLIN_ZONE = [
  "BEGIN:VTIMEZONE",
  "TZID:Europe/Berlin",
  "BEGIN:DAYLIGHT",
  "TZOFFSETFROM:+0100",
  "TZOFFSETTO:+0200",
  "TZNAME:CEST",
  "DTSTART:19700329T020000",
  "RRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=-1SU",
  "END:DAYLIGHT",
  "BEGIN:STANDARD",
  "TZOFFSETFROM:+0200",
  "TZOFFSETTO:+0100",
  "TZNAME:CET",
  "DTSTART:19701025T030000",
  "RRULE:FREQ=YEARLY;BYMONTH=10;BYDAY=-1SU",
  "END:STANDARD",
  "END:VTIMEZONE",
];
