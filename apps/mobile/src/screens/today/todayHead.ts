import type { IsoDate } from "@studium-autopilot/core";
import {
  displayWidth,
  joinParts,
  longDay,
  longDayWithYear,
  monthName,
  textWidth,
  UNSEEN,
  weekdayShort,
} from "../../ui/text";

/** Between the greeting and the date (`SPACE.m`). */
const GAP = 12;
/**
 * How far the greeting may shrink to keep its lines before the name moves under it: as far as the eye doesn't see (`UNSEEN`),
 * so the page's display line keeps one size by the hour and by the phone, and on an iPhone stays above another page's title
 * (24 pt at 1×).
 */
const SHRINK = UNSEEN;
/**
 * What a line that can't wrap keeps to spare: the serif's estimate runs up to 1 % short of the font for a single word ("Maria",
 * "Siobhán"; measured in Chromium, iOS sets the same font a little differently), and the line would break inside it. The date
 * beside the greeting too: an iPhone draws it up to 1.5 % wider than estimated, and the greeting would break for it.
 */
const WORD_SLACK = 1.02;
const NO_BREAK_SPACE = String.fromCharCode(0xa0);

/**
 * The greeting's words by Berlin wall time, as the plugin's dashboard has them (`dashboard.js`): before 5 "Gute Nacht", before
 * 11 "Guten Morgen", before 18 "Guten Tag", else "Guten Abend".
 */
function salutation(minute: number): string {
  const hour = Math.floor(minute / 60);
  return hour < 5 ? "Gute Nacht" : hour < 11 ? "Guten Morgen" : hour < 18 ? "Guten Tag" : "Guten Abend";
}

/** The first name's words ("Anna Lena"), none where Einstellungen has no first name. */
function nameWords(name?: string): string[] {
  return (name ?? "").split(/\s+/).filter(Boolean);
}

/**
 * The name's `words` in lines at `size`, as many to a line as fit its `room` (by the line's index), broken only between words and
 * after a hyphen of their own ("Friedrich-" over "Wilhelm"), as German sets a name; a piece wider than its room stands alone.
 */
function wrap(words: readonly string[], room: (line: number) => number, size: number): string[] {
  const lines: string[] = [];
  for (const word of words) {
    (word.match(/[^-]*-|[^-]+/g) ?? [word]).forEach((piece, i) => {
      const last = lines[lines.length - 1];
      const joined = last === undefined ? null : i > 0 ? `${last}${piece}` : `${last} ${piece}`;
      if (joined !== null && displayWidth(joined, size) <= room(lines.length - 1)) lines[lines.length - 1] = joined;
      else lines.push(piece);
    });
  }
  return lines;
}

/** The date, longest first: "Mittwoch, 11. November 2026" … "Mi, 11.11.". */
export function dateForms(date: IsoDate): string[] {
  const [, month = "", day = ""] = date.split("-");
  const name = monthName(Number(month));
  const short = weekdayShort(date);
  return [
    longDayWithYear(date),
    longDay(date),
    `${short}, ${Number(day)}. ${name}`,
    `${short}, ${Number(day)}. ${name.length <= 4 ? name : `${name.slice(0, 3)}.`}`,
    `${short}, ${day}.${month}.`,
  ];
}

/** The study semester beside the date under the greeting, longest first: "1. FS · WS 2026/27", "1. FS · WS 26/27". */
export function semesterForms(studySemester: number | null, semester: string): string[] {
  const forms = [semester, semester.replace(/\b20(\d\d)\/(\d\d)\b/, "$1/$2")].map((name) =>
    joinParts(studySemester ? `${studySemester}. FS` : null, name),
  );
  return forms.filter((form, i) => forms.indexOf(form) === i);
}

export interface HeadInput {
  date: IsoDate;
  /** Berlin minutes after midnight. */
  minute: number;
  name?: string;
  /**
   * The study semester's forms, longest first, on an iPhone, where nothing else says it. With it the date leaves the greeting's
   * line and shares the line under it with the semester.
   */
  second?: readonly string[];
  /** The line's width in points. */
  width: number;
  /** What stands at the first line's end and takes room from that line only: the search button. */
  aside: number;
  /** Font sizes in points as drawn (Dynamic Type included). */
  greetingSize: number;
  dateSize: number;
  secondSize: number;
}

export interface Head {
  /**
   * One line, or the name under the greeting's words ("Guten Morgen,\nAlexandra"); a name too wide for the line in lines of its
   * own, broken between its words or after its hyphen ("Guten Morgen,\nMaria Johanna\nKatharina").
   */
  greeting: string;
  greetingSize: number;
  date: string;
  second: string | null;
  /** The date and the semester share one line; at the largest text sizes each has its own. */
  oneLine: boolean;
  /**
   * How many of the greeting's lines stand beside the date, the rest under that row across the whole line: the first on an
   * iPad, none on an iPhone and where the date finds no room there.
   */
  beside: 0 | 1;
}

/**
 * Heute's head: the greeting left in the display serif. On an iPhone it shares its line with the search button alone and the date
 * stands under it, the study semester at that line's end (Philip, 29.12.: beside the date and the button the greeting broke before
 * the name and the head took three lines). On an iPad the date stands right of the greeting in the longest form that fits; only
 * the greeting's first line stands beside it, the name's lines under that row have the whole line. Where the greeting with the name leaves no room for the
 * date, it shrinks as far as the eye doesn't see, then the name moves under the greeting's words, and a name wider than the
 * line there breaks between its words or after its hyphen; where even the greeting's words leave the date no room (the largest
 * text sizes), the date moves under the greeting. The name always stays: it is the student's own. The estimate decides the plan;
 * the screen lets the greeting wrap where a font runs wider, so nothing is ever cut. The search button (`aside`) keeps the first
 * line's end in every plan.
 */
export function todayHead(input: HeadInput): Head {
  const dates = dateForms(input.date);
  const seconds = input.second?.length ? input.second : null;
  const dateWidth = (form: string) => textWidth(form, "semibold", input.dateSize) * WORD_SLACK;
  const secondWidth = (form: string) => textWidth(form, "regular", input.secondSize) * WORD_SLACK;
  const shortest = dates[dates.length - 1] ?? "";
  /** The date in its longest form within `room`. */
  const dateIn = (room: number) => dates.find((form) => dateWidth(form) <= room) ?? shortest;
  /** What stands under the greeting: the semester names the year, so the date beside it doesn't; its form shortens before the date's. */
  const below = (): Pick<Head, "date" | "second" | "oneLine"> => {
    if (!seconds) return { date: dateIn(input.width), second: null, oneLine: true };
    const days = dates.slice(1);
    for (const date of days)
      for (const second of seconds)
        if (dateWidth(date) + GAP + secondWidth(second) <= input.width) return { date, second, oneLine: true };
    return {
      date: days.find((form) => dateWidth(form) <= input.width) ?? shortest,
      second: seconds.find((form) => secondWidth(form) <= input.width) ?? seconds[seconds.length - 1] ?? null,
      oneLine: false,
    };
  };
  const words = salutation(input.minute);
  const name = nameWords(input.name);
  const full = input.greetingSize;
  /** The sizes the greeting may take, largest first: its own, then half points down to `SHRINK`. */
  const sizes = [full];
  for (let size = Math.ceil(full * 2) / 2 - 0.5; size >= full * SHRINK; size -= 0.5) sizes.push(size);
  const first = input.width - input.aside;
  const nextToDate = first - GAP - dateWidth(shortest);
  /** Each greeting line's room: the first beside the date's shortest form, the rest the whole line. */
  const beside = (line: number) => (line === 0 ? nextToDate : input.width);
  const whole = (line: number) => (line === 0 ? first : input.width);
  /** The room `line` needs at `size`: a word on its own (no space, no hyphen inside) with `WORD_SLACK`. */
  const needs = (line: string, size: number) => displayWidth(line, size) * (/ |-./.test(line) ? 1 : WORD_SLACK);
  /**
   * The greeting's forms at `size`, in the order they're tried, each line within its `room`: one line, its name one word so a
   * wrap breaks after the comma ("Guten Tag, Anna Lena"); the name whole under the greeting's words; a name too wide for its
   * room broken between its words or after its hyphen ("Maria Johanna" over "Katharina"). Under the greeting's words the name
   * keeps ordinary spaces, so a font that runs wider breaks it between words too, never inside one.
   */
  const forms = (room: (line: number) => number, size: number): string[][] => {
    if (!name.length) return [[words]];
    const broken = wrap(name, (line) => room(line + 1), size);
    return [
      [`${words}, ${name.join(NO_BREAK_SPACE)}`],
      [`${words},`, name.join(" ")],
      ...(broken.length > 1 ? [[`${words},`, ...broken]] : []),
    ];
  };
  /** The first form, in their order, whose lines fit their `room` at some size, at the largest such size. */
  const plan = (room: (line: number) => number) => {
    for (let form = 0; form < 3; form++) {
      for (const size of sizes) {
        const lines = forms(room, size)[form];
        if (lines?.every((line, i) => needs(line, size) <= room(i))) return { lines, size };
      }
    }
    return null;
  };
  const head = (lines: string[], size: number, at: Pick<Head, "date" | "second" | "oneLine">, next: 0 | 1): Head => ({
    greeting: lines.join("\n"),
    greetingSize: size,
    ...at,
    beside: next,
  });

  // Beside the date: the largest size at which the first line fits beside its shortest form, with the longest that fits.
  const next = seconds ? null : plan(beside);
  if (next) {
    const date = dateIn(first - needs(next.lines[0] ?? words, next.size) - GAP);
    return head(next.lines, next.size, { date, second: null, oneLine: true }, 1);
  }
  // Under the greeting, which then has the whole line.
  const under = below();
  const stacked = plan(whole);
  if (stacked) return head(stacked.lines, stacked.size, under, 0);
  // A greeting or a piece of the name wider than its line even shrunk (the largest text sizes on a narrow iPhone, a very long name):
  // it shrinks as far as it must rather than break.
  const all = forms(whole, full);
  const last = all[all.length - 1] ?? [words];
  const fitting = Math.min(...last.map((line, i) => whole(i) / needs(line, 1)));
  return head(last, Math.min(full, Math.floor(fitting * 2) / 2), under, 0);
}
