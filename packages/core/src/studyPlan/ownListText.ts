/** Parsing and serializing plain-text chapter outlines for own study-plan lists. */
import type { DraftChapter, DraftPart } from "./ownList";
import { MAX_MINUTES, MAX_PAGES, MAX_TITLE } from "./ownList";
import { chapterMinutes } from "./today";

const BULLET = /^[-–—•*·▪◦➢►▶■□\uf0a7\uf0b7\uf0d8\uf0fc]\s*/;
const LABEL = /^(?:kapitel|kap\.|chapter|teil|lektion|einheit|unit)\s+(?=[0-9IVXLC])/i;
// "1", "1.", "2.1", "2.1." and "3:" or "3)"; Roman numerals and single letters only with a mark ("IV.", "A)"), so "CV erstellen"
// stays a title.
const NUMBER = /^(?:(\d{1,3}(?:\.\d{1,3})*)[.:)]?|([IVXLC]{1,6})[.:)]|([A-Z])[.)])\s+/;
// After "Kapitel" any number counts ("Kapitel IV Märkte").
const LABELLED = /^(?:(\d{1,3}(?:\.\d{1,3})*)|([IVXLC]{1,6})|([A-Z]))[.:)]?\s+/;
const DASH = /^[-–—:]\s+/;
// "S" without its dot only after a space: "the 1970s" and "McKinsey 7S" are titles.
const AMOUNT = /(\d{1,4}(?:[.,]\d+)?)\s*(s\.|(?<=\s)s|seiten|folien|min\.?|minuten|std\.?|stunden|h)$/i;
/** Longer than any amount: only so much of a line's end is searched for one. */
const AMOUNT_ROOM = 40;
const SPACE = /\s/;
const DIGIT = /\d/;
const DOT = /\./;
const ELLIPSIS = /…/;
/** What may stand between a title and its amount. */
const BETWEEN = /[\s·,;|–—-]/;

/**
 * Where the run of `kind` that ends at `end` begins. The ends of a line are read from behind, character by character: an
 * assistant's text is read on the server too, and a pattern that looks for its end again from every space of a line took seconds
 * for a few hundred of them.
 */
function runStart(text: string, end: number, kind: RegExp): number {
  let at = end;
  while (at > 0 && kind.test(text[at - 1]!)) at -= 1;
  return at;
}

/** Without a contents page's page number behind dot leaders or a wide gap: where the chapter begins, not how long it is. */
function withoutLeader(text: string): string {
  const end = runStart(text, text.length, SPACE);
  const digits = runStart(text, end, DIGIT);
  if (digits === end || end - digits > 4) return text;
  const gap = runStart(text, digits, SPACE);
  const dots = runStart(text, gap, DOT);
  const lead = gap - dots >= 2 ? dots : runStart(text, gap, ELLIPSIS);
  if (lead === gap && digits - gap < 3) return text;
  return text.slice(0, runStart(text, lead, SPACE));
}

interface Line {
  sub: boolean;
  number: string | null;
  title: string;
  pages: number | null;
  minutes: number | null;
}

/** A bare number is a page number or a numbering left over, not a chapter. */
const isTitle = (text: string): boolean => text.trim() !== "" && !/^[\d.:)]+$/.test(text.trim());

/**
 * The amounts at a line's end, in either order, and what stands before them. Cut off from the end, then judged from the first one
 * on, each amount once: whether "28 S" is one depends on what the line reads before it.
 */
function takeAmounts(line: string): { rest: string; pages: number | null; minutes: number | null } {
  const cuts: { text: string; value: number; unit: string }[] = [];
  let before = line.replace(/\s+/g, " ");
  for (;;) {
    let end = runStart(before, before.length, SPACE);
    if (before[end - 1] === ")") end = runStart(before, end - 1, SPACE);
    const amount = AMOUNT.exec(before.slice(Math.max(0, end - AMOUNT_ROOM), end));
    if (!amount) break;
    cuts.push({ text: before, value: Number(amount[1]!.replace(",", ".")), unit: amount[2]!.toLowerCase() });
    let cut = runStart(before, end - amount[0].length, SPACE);
    if (before[cut - 1] === "(") cut -= 1;
    before = before.slice(0, runStart(before, cut, BETWEEN));
  }
  let rest = before;
  let pages: number | null = null;
  let minutes: number | null = null;
  for (const { text, value, unit } of cuts.reverse()) {
    if (unit === "s" && !isTitle(rest)) {
      // Lists saved from "Kapitel 1 28 S" hold "28 S" as the title: without another title it stays one, or the chapter is lost.
      rest = text;
      pages = minutes = null;
    } else if (/^(s\.?|seiten|folien)$/.test(unit)) pages = Math.round(value);
    else minutes = Math.round(/^min/.test(unit) ? value : value * 60);
  }
  return { rest, pages, minutes };
}

/** A stored title as its line reads today: a list saved while "28 S" still counted as title has "Märkte, 28 S" for "Märkte". */
export const titleAsRead = (title: string): string => takeAmounts(title).rest;

function readLine(raw: string): Line | null {
  const indent = /^[\t \u00a0]+/.exec(raw)?.[0].length ?? 0;
  let text = raw.trim().replace(BULLET, "");
  const labelled = LABEL.test(text);
  text = text.replace(LABEL, "");
  const number = (labelled ? LABELLED : NUMBER).exec(text);
  const found = number ? (number[1] ?? number[2] ?? number[3] ?? null) : null;
  if (number) text = text.slice(number[0].length);
  text = text.replace(DASH, "");
  const { rest, pages, minutes } = takeAmounts(withoutLeader(text));
  const title = rest.replace(/\s+/g, " ").trim().slice(0, MAX_TITLE).trim();
  if (!isTitle(title)) return null;
  return {
    sub: indent > 0,
    number: found,
    title,
    pages: pages && pages <= MAX_PAGES ? pages : null,
    minutes: minutes && minutes <= MAX_MINUTES ? minutes : null,
  };
}

/**
 * The text as chapters: a line per chapter, sub-chapters indented or numbered under it; empty lines and lines without a title
 * left out. A sub-chapter's pages and minutes count for its chapter when the chapter line has none, up to what a stored chapter
 * holds: more would be dropped with the next start (`normalizeOwnList`).
 */
export function parseChapterText(text: string): DraftChapter[] {
  const chapters: {
    number: string | null;
    title: string;
    pages: number | null;
    minutes: number | null;
    parts: (DraftPart & { pages: number | null; minutes: number | null })[];
  }[] = [];
  for (const raw of text.split(/\r?\n/)) {
    const line = readLine(raw);
    if (!line) continue;
    const chapter = chapters.at(-1);
    const parent = chapter ? (chapter.number ?? String(chapters.length)) : null;
    const under = parent !== null && line.number !== null && line.number.startsWith(`${parent}.`);
    if (chapter && (line.sub || under))
      chapter.parts.push({ number: line.number, title: line.title, pages: line.pages, minutes: line.minutes });
    else chapters.push({ number: line.number, title: line.title, pages: line.pages, minutes: line.minutes, parts: [] });
  }
  const sum = (values: readonly (number | null)[], max: number) =>
    values.some((v) => v !== null)
      ? Math.min(
          max,
          values.reduce<number>((s, v) => s + (v ?? 0), 0),
        )
      : null;
  return chapters.map((c) => ({
    number: c.number,
    title: c.title,
    pages:
      c.pages ??
      sum(
        c.parts.map((p) => p.pages),
        MAX_PAGES,
      ),
    minutes:
      c.minutes ??
      sum(
        c.parts.map((p) => p.minutes),
        MAX_MINUTES,
      ),
    parts: c.parts.map((p) => ({ number: p.number, title: p.title })),
  }));
}

/** The chapters as the text `parseChapterText` reads back: "2 Märkte · 28 S. · 90 Min.", sub-chapters indented. */
export function chapterText(chapters: readonly DraftChapter[]): string {
  const numbered = (number: string | null, title: string) => (number ? `${number} ${title}` : title);
  return chapters
    .flatMap((c) => [
      [numbered(c.number, c.title), c.pages ? `${c.pages} S.` : null, c.minutes ? `${c.minutes} Min.` : null]
        .filter(Boolean)
        .join(" · "),
      ...c.parts.map((p) => `  ${numbered(p.number, p.title)}`),
    ])
    .join("\n");
}

/** The time a chapter takes in the plan: the student's own minutes, else by pages, sub-chapters or 45 minutes. */
export function draftMinutes(chapter: Pick<DraftChapter, "pages" | "minutes" | "parts">): number {
  return chapter.minutes ?? chapterMinutes({ pages: chapter.pages, partCount: chapter.parts.length, level: "normal" });
}
