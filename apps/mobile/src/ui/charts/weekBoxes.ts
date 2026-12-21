import type { GridItem } from "@studium-autopilot/core";
import { boxContent, nameLineCount, type BoxContent } from "./boxContent";
import { roomForm, type RoomStyle } from "./boxLines";
import { exceptionForms, timeMoved, unofficialForms, type UsualSlot } from "./exceptionLines";
import { count, dayMonth, time } from "../text/format";
import { COURSE_KIND_LABEL } from "../text/labels";
import { parallelNeed, type ParallelEntry } from "./parallelLines";
import { UNOFFICIAL_MARK, unofficialLabel, unofficialWords } from "../text/unofficial";
import type { BoxNeed } from "./weekPlacement";

/** Below this width a box keeps less padding beside its text; at a larger text size, below this width per 12 pt of it. */
export const NARROW = 56;

/**
 * A named box narrower than this (an iPhone SE's column: 59 pt) keeps 1 pt beside its text instead of 3: with 3, "abschluss"
 * and "Methoden" fit no line even shrunk, and the names broke into "Jahres- / ab- / schluss" and "Metho- / den" (review 17.11.).
 * An iPhone 18 Pro's box is 64 pt. Measured per 12 pt of the drawn text: at 1.35 times the size a 393 pt iPhone's 61 pt box is as
 * narrow for its text as a 45 pt box at 12 pt, and with 3 pt beside it named Tuesday's B180 lecture by its code alone.
 */
const NAMED_NARROW = 60;

/**
 * The line height of a box shorter than an hour, where it gains a line: 14 pt for the 12 pt text, which needs about 14.3 for its
 * ascenders and descenders, in place of 16. A 45-minute box of an iPhone's 45 pt hour is 31.75 pt: one line of 16 with its
 * padding, "Jahresab-" as a fragment (review 17.11.); two of 14, "Jahresab-", "schluss". The text keeps its size.
 */
const TIGHT_LINE = 14;

/**
 * A week box's frame as `GridBox` draws it: its padding and edges, the height of a line and the gap between lines. A box headed
 * by its code (an iPad's week) has 16 pt lines 1 pt apart; a named box (an iPhone's) sets them without the gap, as Obsidian's
 * week on a phone. A box shorter than an hour sets them 14 pt apart where that holds one more (`TIGHT_LINE`).
 */
export interface BoxFrame {
  padX: number;
  padY: number;
  left: number;
  right: number;
  /** Frame above and below. */
  edgeY: number;
  line: number;
  gap: number;
}

type FrameItem = Pick<
  GridItem,
  "kind" | "exception" | "cancelReason" | "placeholder" | "online" | "now" | "blockStart" | "blockEnd"
>;

/**
 * The frame of `item`'s box at `width`, and for a box shorter than an hour at its `height`, for text drawn `scale` times its 12 pt
 * (`textScale("small", fontScale)`): its lines grow with the text, padding and edges keep their size.
 */
export function boxFrame(item: FrameItem, width: number, named: boolean, height?: number, scale = 1): BoxFrame {
  const quietCancel = item.cancelReason === "break" || item.cancelReason === "dayOff";
  const outlined = item.kind !== "lecture" && !item.exception && !quietCancel;
  const framed = item.placeholder || outlined || item.online;
  const edge = item.now ? 2 : framed ? 1 : 0;
  const frame: BoxFrame = {
    padX: named ? (width / scale < NAMED_NARROW ? 1 : 3) : width / scale < NARROW ? 2 : 4,
    padY: named ? 2 : 3,
    left: item.placeholder ? Math.max(1, edge) : 3,
    right: edge,
    edgeY: edge,
    line: 16,
    gap: named ? 0 : 1,
  };
  if (height === undefined || item.blockEnd - item.blockStart >= 60) return frame;
  const inner = height - 2 * edge;
  const lines = Math.floor(inner / (TIGHT_LINE * scale));
  if (lines <= frameLines(frame, height, scale)) return frame;
  // What the lines leave is padding, as much as usual at most; in quarter points, so the lines it leaves are never a hair short.
  const padY = Math.min(frame.padY, Math.floor(((inner - lines * TIGHT_LINE * scale) / 2) * 4) / 4);
  return { ...frame, padY, line: TIGHT_LINE, gap: 0 };
}

/** The width for text inside a box's frame. */
export function frameText(frame: BoxFrame, width: number): number {
  return width - 2 * frame.padX - frame.left - frame.right;
}

/**
 * How many lines a box this tall holds inside its frame, for text drawn `scale` times its size: `line` is the style's line height,
 * which iOS and the web grow with the text as they grow its size (`Txt`'s `maxFontSizeMultiplier`), the 14 pt of a short box too.
 */
export function frameLines(frame: BoxFrame, height: number, scale = 1): number {
  return Math.max(
    1,
    Math.floor((height - 2 * frame.padY - 2 * frame.edgeY + frame.gap) / (frame.line * scale + frame.gap)),
  );
}

/** What `parallelEntries` reads of a session: a week's `GridItem`, or a widget's session (`widgets/weekShared.ts`). */
export type EntryItem = Pick<
  GridItem,
  | "moduleCode"
  | "shortCode"
  | "title"
  | "kind"
  | "room"
  | "cancelReason"
  | "exception"
  | "unofficial"
  | "placeholder"
  | "startsOn"
>;

/** The most lines an hour grows for a name: a title longer than that shows its first words (`nameHead`). */
const MOST_NAME_LINES = 5;

/**
 * What a shared box says of each session: its module (code and name), and its room, on an iPad with its kind in words (the box's
 * neutral fill doesn't tell a lecture from an exercise, as filled and outlined boxes do); or "Fällt aus" for a cancelled one, or
 * for a course that starts later, when. Those two and a changed session stand apart from the module's sessions as planned
 * (`ParallelEntry.key`). A second session of a module the box names already is headed by its kind ("Tutorium" under
 * "Jahresabschluss" and "Fällt aus"): on an iPhone SE the name again took three more lines and grew the hours by 61 % (review
 * 17.11.); a course of it that begins later may shrink to its start (`ParallelEntry.later`). The chat's word on a room is written
 * in the grid's form (`style`), as a box of its own writes it ("HS 21ⓘ"; "Kupferbau, Hörsaal 21ⓘ" ran past every iPhone's
 * shared box); without one, as the chat said it.
 */
export function parallelEntries<T extends EntryItem>(
  items: readonly T[],
  nameOf: (item: T) => string,
  named: boolean,
  style?: RoomStyle,
): ParallelEntry[] {
  const room = style ? (text: string) => roomForm(text, style) : undefined;
  const keys = new Map<string, string>();
  return items.map((item) => {
    const module = item.moduleCode ?? item.title;
    const note: ParallelEntry["note"] = item.placeholder
      ? { text: item.startsOn ? `ab ${dayMonth(item.startsOn)}` : "später", face: "regular" }
      : item.cancelReason
        ? { text: "Fällt aus", face: "bold" }
        : item.unofficial
          ? { text: `${unofficialWords(item.unofficial, room)}${UNOFFICIAL_MARK}`, face: "bold" }
          : null;
    const key = note ? `${module}|${note.text}` : item.exception ? `${module}|geändert` : module;
    const twin = keys.has(module) && keys.get(module) !== key;
    if (!keys.has(module)) keys.set(module, key);
    return {
      code: named ? null : (item.moduleCode ?? null),
      shortCode: named ? null : (item.shortCode ?? null),
      name: twin ? COURSE_KIND_LABEL[item.kind] : nameOf(item),
      key,
      room: note ? null : (item.room ?? null),
      note,
      kind: named || note || twin ? null : COURSE_KIND_LABEL[item.kind],
      later: item.placeholder && twin,
    };
  });
}

/**
 * What VoiceOver reads for a shared box, as the box reads: each session's module, kind, time and room, "fällt aus", and for a
 * course that begins later its start (it read that course's time and room as this week's, review 17.11.).
 */
export function sharedBoxLabel(items: readonly GridItem[], nameOf: (item: GridItem) => string): string {
  const sessions = items.map((item) =>
    [
      [item.moduleCode, nameOf(item)].filter(Boolean).join(" "),
      COURSE_KIND_LABEL[item.kind],
      `${time(item.startMinute)} bis ${time(item.endMinute)}`,
      item.room,
      item.cancelReason ? "fällt aus" : null,
      unofficialLabel(item.unofficial),
      item.placeholder && item.startsOn ? `ab ${dayMonth(item.startsOn)}` : null,
    ]
      .filter(Boolean)
      .join(", "),
  );
  return `${count(items.length, "Lehrveranstaltung", "Lehrveranstaltungen")}: ${sessions.join("; ")}`;
}

/**
 * Sessions beside a session of their own module at the same hour (a cancelled lecture and the tutorial group chosen at its hour;
 * an Übung and a course of the module that begins later): their boxes say their kind right after the name (`BoxInput.twin`).
 */
export function twinsOf(items: readonly GridItem[]): ReadonlySet<GridItem> {
  const twins = new Set<GridItem>();
  for (const a of items) {
    for (const b of items) {
      if (
        a !== b &&
        a.moduleCode &&
        a.moduleCode === b.moduleCode &&
        a.column === b.column &&
        a.blockStart < b.blockEnd &&
        b.blockStart < a.blockEnd
      )
        twins.add(a);
    }
  }
  return twins;
}

/**
 * What a drawn box asks of the hours it spans (`crowdedScale`): one session's box its module's name whole, and beside a box of
 * its own module its kind too (`twin`, what tells the two apart), its room as well where it can; a shared box each module's
 * name, and each session's room (`parallelNeed`). Rooms in the grid's form (`style`); the text at the size the boxes draw it,
 * `scale` times 12 pt, in lines that grow with it (`gridBoxContent`).
 */
export function boxNeed(
  items: readonly GridItem[],
  width: number,
  nameOf: (item: GridItem) => string,
  named: boolean,
  twins: ReadonlySet<GridItem>,
  style: RoomStyle,
  scale = 1,
): BoxNeed {
  const only = items.length === 1 ? items[0] : undefined;
  if (!only) return parallelNeed(parallelEntries(items, nameOf, named, style), width, style, scale);
  const frame = boxFrame(only, width, named, undefined, scale);
  const height = (lines: number) =>
    2 * frame.padY + 2 * frame.edgeY + lines * (frame.line * scale + frame.gap) - frame.gap;
  // A name with a word no line holds whole asks no more lines: more hours wouldn't show it either.
  const count = nameLineCount(nameOf(only), frameText(frame, width) / scale);
  const lines = Number.isFinite(count) ? Math.min(MOST_NAME_LINES, count) : 1;
  if (!twins.has(only) || named || !KIND[only.kind]) return { must: height(lines), want: height(lines) };
  // The fewest lines in which the box says its kind, then its room as well.
  let must: number | null = null;
  for (let more = 0; more <= 3; more++) {
    const content = gridBoxContent(only, nameOf(only), null, width, height(lines + more), named, style, true, scale);
    if (content.kind) must ??= height(lines + more);
    if (must !== null && (content.room || content.note || (!only.room && !only.online)))
      return { must, want: height(lines + more) };
  }
  return { must: must ?? height(lines), want: must ?? height(lines) };
}

/** The kind's pill in a box: its word, as the session sheet says it (one word everywhere; "Tut" stood beside "Tutorium", review 17.11.). */
const KIND: Readonly<Record<GridItem["kind"], string | null>> = {
  lecture: null,
  exercise: COURSE_KIND_LABEL.exercise,
  tutorial: COURSE_KIND_LABEL.tutorial,
  seminar: COURSE_KIND_LABEL.seminar,
  other: null,
};

/**
 * What `GridBox` writes into a session's box `width` × `height` points (`boxContent`): its module's name (`name`), headed by the
 * code where the week shows codes (an iPad's, not `named`), then a later start or what changed (the struck room whole, else
 * the new room), else the room ("online" without one) in the grid's form (`style`), then the kind's pill; beside a box of its
 * own module the pill right after the name (`twin`). `scale`: the size the box draws its text at over the 12 pt `textWidth`
 * measures (`textScale("small", fontScale)`): every text is measured against the box's width over it and its lines counted at
 * line heights grown by it, so a box says at a larger text size only what it holds whole there (at 12 pt, from ×1.35 names,
 * rooms and changes ran up to 1.8 times past an iPhone's box, more than a line may shrink).
 *
 * Where nothing names the module at that size, not even its code (for example a 320 pt iPad window from about 1.24 times the size
 * on, an iPhone SE at the accessibility sizes with a five-character code), the box sets its text at the largest size at which it
 * names its module, never under the default (`BoxContent.size`): every box names its module (Philip, 16.11.), and the sheet a
 * tap opens has everything at the student's size.
 */
export function gridBoxContent(
  item: GridItem,
  name: string,
  usual: UsualSlot,
  width: number,
  height: number,
  named: boolean,
  style: RoomStyle,
  twin = false,
  scale = 1,
): BoxContent {
  const at = (size: number) => boxContentAt(item, name, usual, width, height, named, style, twin, size);
  const content = at(scale);
  if (names(content)) return content;
  for (let size = scale - SIZE_STEP; size > 1; size -= SIZE_STEP) {
    const smaller = at(size);
    if (names(smaller)) return { ...smaller, size: size / scale };
  }
  const plain = scale > 1 ? at(1) : content;
  return names(plain) ? { ...plain, size: 1 / scale } : content;
}

/** How far a box's text steps down from the drawn size until it names its module (`gridBoxContent`). */
const SIZE_STEP = 0.05;

/** The box says something of its module: its code, or its name or first words. */
const names = (content: BoxContent) => content.code || content.head !== null || content.name.length > 0;

/** `gridBoxContent` with the text at `scale` times 12 pt. */
function boxContentAt(
  item: GridItem,
  name: string,
  usual: UsualSlot,
  width: number,
  height: number,
  named: boolean,
  style: RoomStyle,
  twin: boolean,
  scale: number,
): BoxContent {
  const frame = boxFrame(item, width, named, height, scale);
  // What 12 pt text of this width takes the room the box has at the drawn size.
  const text = frameText(frame, width) / scale;
  return boxContent({
    code: named ? null : (item.moduleCode ?? null),
    lastCode: item.moduleCode ?? null,
    shortCode: item.shortCode ?? null,
    brief: item.blockEnd - item.blockStart < 60,
    name,
    room: item.room ?? (item.online ? "online" : null),
    style,
    note: item.placeholder
      ? [item.startsOn ? `ab ${dayMonth(item.startsOn)}` : "später"]
      : item.unofficial
        ? unofficialForms(item.unofficial, style, text)
        : exceptionForms(item, usual, style, text),
    noteFace: item.placeholder ? "regular" : "bold",
    roomAfterNote: !item.placeholder && !item.unofficial && timeMoved(item, usual),
    kind: named || item.placeholder ? null : KIND[item.kind],
    twin,
    width: text,
    lines: frameLines(frame, height, scale),
  });
}

/**
 * The width from which a grid's columns write a room with its building ("Kupferbau, HS 21"): an iPad Pro's columns, about 170 pt
 * in landscape and 185 in portrait. An iPad Air's (142 pt) and an iPhone's (64 pt) write "HS 21".
 */
export const BUILDING_COLUMN = 160;

/**
 * How the grid writes its rooms, one form for every box (design.md: a room is written one way everywhere; neighbours read
 * "Kupferbau, Hörsaal 21", "Kupferbau, HS 22" and "Neue Aula, Hörsaal 9", review 17.11.), chosen by the width of its columns,
 * which the device and its orientation set, never by the week's content: picked by what showed most, the form changed for every
 * room of an iPad Air's week when a group was chosen (review 17.11.). A box with no line for its room in that form leaves it to
 * the sheet rather than writing it another way; only a room with a word wider than the box takes a shorter form (`roomFit`).
 */
export function roomStyleFor(columnWidth: number): RoomStyle {
  return columnWidth >= BUILDING_COLUMN ? "short" : "number";
}
