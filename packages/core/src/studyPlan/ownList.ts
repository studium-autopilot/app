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
import { lectureWeekOf } from "./lectureWeek";
import { titleAsRead } from "./ownListText";

import type { ChapterList } from "./types";

export const MAX_OWN_CHAPTERS = 40;
export const MAX_OWN_PARTS = 40;
export const MAX_TITLE = 140;
export const MAX_SOURCE = 120;
export const MAX_PAGES = 2000;
export const MAX_MINUTES = 1200;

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

export { chapterText, draftMinutes, parseChapterText } from "./ownListText";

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
function continues(
  before: readonly Matchable[],
  after: readonly Matchable[],
  groups: (group: number) => number | null,
): (number | null)[] {
  const result: (number | null)[] = after.map(() => null);
  const used = new Set<number>();
  const pairs: { a: number; b: number; distance: number }[] = [];
  after.forEach((item, a) => {
    const group = groups(item.group);
    const title = titleKey(item.title);
    before.forEach((old, b) => {
      if (old.group === group && titleKey(titleAsRead(old.title)) === title)
        pairs.push({ a, b, distance: Math.abs(item.place - old.place) });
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
export function draftChapters(
  previous: readonly OwnChapter[],
  drafts: readonly DraftChapter[],
  newId: () => string,
): OwnChapter[] {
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

/**
 * An own list as the plan reads lists: keys from the ids, numbers by place where none was typed, every chapter there to learn, but
 * a week of the lecture only once it began (`lectureWeek.ts`).
 */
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
        lectureDate: lectureWeekOf(c.title, own.semester),
        interimTestDate: null,
        inPastExams: null,
        minutes: c.minutes,
        parts: c.parts.map((p, j) => ({
          key: partKey(own.moduleCode, own.semester, c.id, p.id),
          number: p.number ?? `${number}.${j + 1}`,
          title: p.title,
        })),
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

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);
const title = (value: unknown): string | null =>
  typeof value === "string" && value.trim() ? value.trim().slice(0, MAX_TITLE) : null;
const amount = (value: unknown, max: number): number | null =>
  typeof value === "number" && Number.isInteger(value) && value > 0 && value <= max ? value : null;
const label = (value: unknown): string | null =>
  typeof value === "string" && value.trim() ? value.trim().slice(0, 12) : null;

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
    return [
      {
        id: c.id,
        number: label(c.number),
        title: name,
        pages: amount(c.pages, MAX_PAGES),
        minutes: amount(c.minutes, MAX_MINUTES),
        parts: parts.slice(0, MAX_OWN_PARTS),
      },
    ];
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
