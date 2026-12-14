/**
 * The student's own chapter list for a module and semester (No. 16): for a module the central data has no list for, or instead
 * of the central one ("Kapitel bearbeiten"). It is written as text, one line per chapter: an indented line, or one numbered
 * under the chapter above ("2.1" under "2"), is a sub-chapter; "28 S." and "90 Min." at the end are optional. Per module and
 * semester one list applies: the own one while it is active, else the central one (`planLists`).
 *
 * Own chapters carry a fixed id that is never shown (`B200:SS 2027:k7f3`, `keys.ts`), so a tick stays with its chapter through
 * renaming, reordering and renumbering: saving the text again keeps a line's id when its title is unchanged, or when it was
 * renamed in the same place (`draftChapters`). Generated ids begin with a small letter, so they never equal a central number
 * (those begin with a digit or a capital); a list copied from the central one keeps the central numbers as ids (`ownFromCentral`),
 * so its ticks are the central list's.
 */
import type { ModuleCode } from "../moduleCode";
import { isStoredModuleCode } from "../storedModuleCode";
import { isSemesterName, type SemesterName } from "../study/semester/semesterName";
import { titleKey } from "../text";
import { isIsoDate, type IsoDate } from "../time/isoDate";
import { chapterKey, isChapterIdSegment, partKey } from "./keys";
import { chapterMinutes } from "./today";
import type { ChapterList } from "./types";

export const MAX_OWN_CHAPTERS = 40;
export const MAX_OWN_PARTS = 40;
const MAX_TITLE = 140;
const MAX_SOURCE = 120;
const MAX_PAGES = 2000;
const MAX_MINUTES = 1200;

export interface OwnPart {
  id: string;
  /** As typed ("2.1"); null: numbered by place. */
  number: string | null;
  title: string;
}

export interface OwnChapter {
  id: string;
  /** As typed ("2", "IV"); null: numbered by place. */
  number: string | null;
  title: string;
  pages: number | null;
  /** The student's own time for the chapter; null: by pages, sub-chapters or 45 minutes (`chapterMinutes`). */
  minutes: number | null;
  parts: readonly OwnPart[];
}

export interface OwnList {
  moduleCode: ModuleCode;
  semester: SemesterName;
  chapters: readonly OwnChapter[];
  /** Where the text came from ("Folien 00, S. 4"); empty when typed. */
  source: string;
  /** The plan starts in this week; null: with the lectures. */
  since: IsoDate | null;
  /** The list applies; false after a switch to the central list ("Zurück zu meiner Liste" sets it again). */
  active: boolean;
  /** Kept over a central list on purpose ("Bei meiner bleiben", or made from it): the switch isn't offered. */
  kept: boolean;
}

/** A line of the text before it has an id. */
export interface DraftPart {
  number: string | null;
  title: string;
}

export interface DraftChapter {
  number: string | null;
  title: string;
  pages: number | null;
  minutes: number | null;
  parts: readonly DraftPart[];
}

/** The user row's key: one own list per module and semester. */
export const ownListKey = (moduleCode: ModuleCode, semester: SemesterName): string => `${moduleCode}:${semester}`;

const BULLET = /^[-–—•*·▪◦➢►▶■□\uf0a7\uf0b7\uf0d8\uf0fc]\s*/;
const LABEL = /^(?:kapitel|kap\.|chapter|teil|lektion|einheit|unit)\s+(?=[0-9IVXLC])/i;
// "1", "1.", "2.1", "2.1." and "3:" or "3)"; Roman numerals and single letters only with a mark ("IV.", "A)"), so "CV erstellen"
// stays a title.
const NUMBER = /^(?:(\d{1,3}(?:\.\d{1,3})*)[.:)]?|([IVXLC]{1,6})[.:)]|([A-Z])[.)])\s+/;
// After "Kapitel" any number counts ("Kapitel IV Märkte").
const LABELLED = /^(?:(\d{1,3}(?:\.\d{1,3})*)|([IVXLC]{1,6})|([A-Z]))[.:)]?\s+/;
const DASH = /^[-–—:]\s+/;
// A contents page's page number behind dot leaders or a wide gap: where the chapter begins, not how long it is.
const LEADER = /\s*(?:\.{2,}|…+|\s{3,})\s*\d{1,4}\s*$/;
const AMOUNT = /[\s·,;|–—-]*\(?\s*(\d{1,4}(?:[.,]\d+)?)\s*(s\.|seiten|folien|min\.?|minuten|std\.?|stunden|h)\s*\)?\s*$/i;

interface Line {
  sub: boolean;
  number: string | null;
  title: string;
  pages: number | null;
  minutes: number | null;
}

function readLine(raw: string): Line | null {
  const indent = /^[\t \u00a0]+/.exec(raw)?.[0].length ?? 0;
  let text = raw.trim().replace(BULLET, "");
  const labelled = LABEL.test(text);
  text = text.replace(LABEL, "");
  const number = (labelled ? LABELLED : NUMBER).exec(text);
  const found = number ? (number[1] ?? number[2] ?? number[3] ?? null) : null;
  if (number) text = text.slice(number[0].length);
  text = text.replace(DASH, "").replace(LEADER, "");
  let pages: number | null = null;
  let minutes: number | null = null;
  for (let amount = AMOUNT.exec(text); amount; amount = AMOUNT.exec(text)) {
    const value = Number(amount[1]!.replace(",", "."));
    const unit = amount[2]!.toLowerCase();
    if (/^(s\.|seiten|folien)$/.test(unit)) pages ??= Math.round(value);
    else if (/^min/.test(unit)) minutes ??= Math.round(value);
    else minutes ??= Math.round(value * 60);
    text = text.slice(0, amount.index);
  }
  const title = text.replace(/\s+/g, " ").trim().slice(0, MAX_TITLE).trim();
  // A bare number is a page number or a numbering left over, not a chapter.
  if (!title || /^[\d.:)]+$/.test(title)) return null;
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
 * left out. A sub-chapter's pages and minutes count for its chapter when the chapter line has none.
 */
export function parseChapterText(text: string): DraftChapter[] {
  const chapters: { number: string | null; title: string; pages: number | null; minutes: number | null; parts: (DraftPart & { pages: number | null; minutes: number | null })[] }[] = [];
  for (const raw of text.split(/\r?\n/)) {
    const line = readLine(raw);
    if (!line) continue;
    const chapter = chapters.at(-1);
    const parent = chapter ? (chapter.number ?? String(chapters.length)) : null;
    const under = parent !== null && line.number !== null && line.number.startsWith(`${parent}.`);
    if (chapter && (line.sub || under)) chapter.parts.push({ number: line.number, title: line.title, pages: line.pages, minutes: line.minutes });
    else chapters.push({ number: line.number, title: line.title, pages: line.pages, minutes: line.minutes, parts: [] });
  }
  const sum = (values: readonly (number | null)[]) => (values.some((v) => v !== null) ? values.reduce<number>((s, v) => s + (v ?? 0), 0) : null);
  return chapters.map((c) => ({
    number: c.number,
    title: c.title,
    pages: c.pages ?? sum(c.parts.map((p) => p.pages)),
    minutes: c.minutes ?? sum(c.parts.map((p) => p.minutes)),
    parts: c.parts.map((p) => ({ number: p.number, title: p.title })),
  }));
}

/** The chapters as the text `parseChapterText` reads back: "2 Märkte · 28 S. · 90 Min.", sub-chapters indented. */
export function chapterText(chapters: readonly DraftChapter[]): string {
  const numbered = (number: string | null, title: string) => (number ? `${number} ${title}` : title);
  return chapters
    .flatMap((c) => [
      [numbered(c.number, c.title), c.pages ? `${c.pages} S.` : null, c.minutes ? `${c.minutes} Min.` : null].filter(Boolean).join(" · "),
      ...c.parts.map((p) => `  ${numbered(p.number, p.title)}`),
    ])
    .join("\n");
}

/** The time a chapter takes in the plan: the student's own minutes, else by pages, sub-chapters or 45 minutes. */
export function draftMinutes(chapter: Pick<DraftChapter, "pages" | "minutes" | "parts">): number {
  return chapter.minutes ?? chapterMinutes({ pages: chapter.pages, partCount: chapter.parts.length, level: "normal" });
}

interface Matchable {
  title: string;
  group: number;
  place: number;
}

/**
 * Which earlier item each new one continues: the same title first (in the same group, then the nearest place), then an item
 * renamed in the same place of the same group. `groups` maps a new item's group to the earlier one's (sub-chapters only match
 * within their chapter, whose id is part of their key).
 */
function continues(before: readonly Matchable[], after: readonly Matchable[], groups: (group: number) => number | null): (number | null)[] {
  const result: (number | null)[] = after.map(() => null);
  const used = new Set<number>();
  const pairs: { a: number; b: number; distance: number }[] = [];
  after.forEach((item, a) => {
    const group = groups(item.group);
    const title = titleKey(item.title);
    before.forEach((old, b) => {
      if (old.group === group && titleKey(old.title) === title) pairs.push({ a, b, distance: Math.abs(item.place - old.place) });
    });
  });
  pairs.sort((x, y) => x.distance - y.distance || x.a - y.a);
  for (const { a, b } of pairs) {
    if (result[a] !== null || used.has(b)) continue;
    result[a] = b;
    used.add(b);
  }
  after.forEach((item, a) => {
    if (result[a] !== null) return;
    const group = groups(item.group);
    const b = before.findIndex((old) => old.group === group && old.place === item.place);
    if (b >= 0 && !used.has(b)) {
      result[a] = b;
      used.add(b);
    }
  });
  return result;
}

/**
 * The text's chapters with ids: each line continues the earlier chapter it matches (`continues`) and keeps its id, so its tick;
 * every other line gets a new id that no earlier chapter had, so a removed chapter's tick never jumps to a new one.
 */
export function draftChapters(previous: readonly OwnChapter[], drafts: readonly DraftChapter[], newId: () => string): OwnChapter[] {
  const fresh = (taken: ReadonlySet<string>) => {
    let id = newId();
    // A clash is rare with random ids; after a few, a counter makes the id unique whatever the source gives.
    for (let n = 1; taken.has(id); n++) id = n < 8 ? newId() : `${id.slice(0, 6)}${n}`;
    return id;
  };
  const chapterOf = continues(
    previous.map((c, place) => ({ title: c.title, group: 0, place })),
    drafts.map((c, place) => ({ title: c.title, group: 0, place })),
    () => 0,
  );
  const taken = new Set(previous.map((c) => c.id));
  const partOf = continues(
    previous.flatMap((c, group) => c.parts.map((p, place) => ({ title: p.title, group, place }))),
    drafts.flatMap((c, group) => c.parts.map((p, place) => ({ title: p.title, group, place }))),
    (group) => chapterOf[group] ?? null,
  );
  const oldParts = previous.flatMap((c) => c.parts);
  let next = 0;
  return drafts.map((draft, i) => {
    const old = chapterOf[i] !== null ? previous[chapterOf[i]!]! : null;
    const id = old ? old.id : fresh(taken);
    taken.add(id);
    const partIds = new Set(old?.parts.map((p) => p.id) ?? []);
    const parts = draft.parts.map((part) => {
      const match = partOf[next++];
      const before = match !== null && match !== undefined ? oldParts[match]! : null;
      const partId = before ? before.id : fresh(partIds);
      partIds.add(partId);
      return { id: partId, number: part.number, title: part.title };
    });
    return { id, number: draft.number, title: draft.title, pages: draft.pages, minutes: draft.minutes, parts };
  });
}

/** A central list as own chapters, its numbers as ids: the copy's keys are the central keys, so its ticks carry over as they are. */
export function ownFromCentral(list: ChapterList): OwnChapter[] {
  return list.chapters.map((c) => ({
    id: c.number,
    number: c.number,
    title: c.title,
    pages: c.pages,
    minutes: c.minutes ?? null,
    parts: c.parts.map((p) => ({ id: p.number, number: p.number, title: p.title })),
  }));
}

/** An own list as the plan reads lists: keys from the ids, numbers by place where none was typed, every chapter there to learn. */
export function ownChapterList(own: OwnList): ChapterList {
  return {
    moduleCode: own.moduleCode,
    semester: own.semester,
    source: own.source,
    provisional: false,
    pastExams: null,
    own: true,
    since: own.since,
    chapters: own.chapters.map((c, i) => {
      const number = c.number ?? String(i + 1);
      return {
        key: chapterKey(own.moduleCode, own.semester, c.id),
        number,
        title: c.title,
        pages: c.pages,
        slides: null,
        url: null,
        lectureDate: null,
        interimTestDate: null,
        inPastExams: null,
        minutes: c.minutes,
        parts: c.parts.map((p, j) => ({ key: partKey(own.moduleCode, own.semester, c.id, p.id), number: p.number ?? `${number}.${j + 1}`, title: p.title })),
      };
    }),
  };
}

/** The lists the plan uses: per module and semester the student's active own list, else the central one. */
export function planLists(central: readonly ChapterList[], own: readonly OwnList[]): ChapterList[] {
  const mine = new Map(own.filter((l) => l.active).map((l) => [ownListKey(l.moduleCode, l.semester), l]));
  const lists = central.map((list) => {
    const replacement = mine.get(ownListKey(list.moduleCode, list.semester));
    if (!replacement) return list;
    mine.delete(ownListKey(list.moduleCode, list.semester));
    return ownChapterList(replacement);
  });
  return [...lists, ...[...mine.values()].map(ownChapterList)];
}

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);
const title = (value: unknown): string | null => (typeof value === "string" && value.trim() ? value.trim().slice(0, MAX_TITLE) : null);
const amount = (value: unknown, max: number): number | null => (typeof value === "number" && Number.isInteger(value) && value > 0 && value <= max ? value : null);
const label = (value: unknown): string | null => (typeof value === "string" && value.trim() ? value.trim().slice(0, 12) : null);

/** A stored own list, field by field; a damaged chapter or sub-chapter is left out, a list without chapters is none. */
export function normalizeOwnList(raw: unknown): OwnList | null {
  if (!isRecord(raw) || !isStoredModuleCode(raw.moduleCode) || !isSemesterName(raw.semester)) return null;
  const ids = new Set<string>();
  const chapters = (Array.isArray(raw.chapters) ? raw.chapters : []).flatMap((c): OwnChapter[] => {
    const name = isRecord(c) ? title(c.title) : null;
    if (!isRecord(c) || !isChapterIdSegment(c.id) || ids.has(c.id) || !name) return [];
    ids.add(c.id);
    const partIds = new Set<string>();
    const parts = (Array.isArray(c.parts) ? c.parts : []).flatMap((p): OwnPart[] => {
      const partTitle = isRecord(p) ? title(p.title) : null;
      if (!isRecord(p) || !isChapterIdSegment(p.id) || partIds.has(p.id) || !partTitle) return [];
      partIds.add(p.id);
      return [{ id: p.id, number: label(p.number), title: partTitle }];
    });
    return [{ id: c.id, number: label(c.number), title: name, pages: amount(c.pages, MAX_PAGES), minutes: amount(c.minutes, MAX_MINUTES), parts: parts.slice(0, MAX_OWN_PARTS) }];
  });
  if (!chapters.length) return null;
  return {
    moduleCode: raw.moduleCode,
    semester: raw.semester,
    chapters: chapters.slice(0, MAX_OWN_CHAPTERS),
    source: typeof raw.source === "string" ? raw.source.trim().slice(0, MAX_SOURCE) : "",
    since: isIsoDate(raw.since) ? raw.since : null,
    active: raw.active !== false,
    kept: raw.kept === true,
  };
}
