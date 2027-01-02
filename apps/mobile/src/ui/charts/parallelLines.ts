import { boxContent, nameLineCount, type BoxContent } from "./boxContent";
import { boxLines, linesFit, nameForms, nameHead, roomFit, roomSet, type RoomStyle } from "./boxLines";
import { SHRINK, textWidth, UNSEEN, type Face } from "../text/textWidth";
import { count, partRuns, plural } from "../text/format";

/** Height of one line in a shared box: a point under a box of its own, so three strips in two hours keep their rooms on an iPad. */
export const PARALLEL_LINE = 15;
/** How far a line may draw into the next: Windows' face ends 16 pt down at 12 pt, and the tails of "g" and "y" were cut. */
const TAILS = 2;

/**
 * A line of a shared box at its text's `scale`. It steps by exactly what `parallelLayout` counts (iOS sets a 15 pt line half a
 * point taller on an iPad, and six of them cut the last), and draws `TAILS` past that.
 */
export function parallelLine(scale: number): { lineHeight: number; height: number; marginBottom: number } {
  return { lineHeight: PARALLEL_LINE, height: (PARALLEL_LINE + TAILS) * scale, marginBottom: -TAILS * scale };
}

/** What `strips` keep around their lines: 1 pt above and below each and between them. */
const around = (strips: number) => 3 * strips - 1;
/**
 * A strip's `gap` between its colour edge and the text and its `pad` after it: 5 and 2, in a phone's column (under 70 pt) 1 and
 * none, so a 393 pt iPhone's strip holds "abschluss" on one line, as a box of its own does.
 */
export function parallelFrame(width: number): { pad: number; gap: number; inset: number } {
  const pad = width < 70 ? 0 : 2;
  const gap = width < 70 ? 1 : 5;
  // With the 3 pt edge and the frame of an outlined strip on the other side.
  return { pad, gap, inset: 3 + gap + pad + 1 };
}
/**
 * The most lines a module's name takes in a shared box ("Jahres-", "ab-", "schluss" in an iPhone SE's column); a longer title
 * shows its first words (`nameHead`). Three long catalog titles in one box grew an iPhone's hours 2.45 times (review 17.11.).
 */
const SHARED_NAME_LINES = 3;
/** The most lines a room takes, set whole ("Kupferbau,", "HS 25"). */
const ROOM_LINES = 2;

export interface ParallelEntry {
  /** The module code; null where the week shows names without codes (an iPhone). */
  code: string | null;
  /** The code where a line has no room for the whole (`GridItem.shortCode`); null: it stays whole. */
  shortCode?: string | null;
  /**
   * What heads the session's lines: the module's short name, else the session's title; for a second session of a module
   * already named in the box, its kind ("Tutorium", `parallelEntries`).
   */
  name: string;
  /**
   * Sessions with one key share a name in the box: a module's sessions as planned (three groups of an Übung). A cancelled
   * session, a changed one and a course that begins later each stand apart under their own name: under another session's name
   * "Mathe / Hörsaal 9 / ab 13.01." read as one session in Hörsaal 9 (review 17.11.).
   */
  key: string;
  room: string | null;
  /** What the session says in place of its room ("Fällt aus" bold, "ab 13.01."); null: its room. */
  note: { text: string; face: Face } | null;
  /** The kind in words ahead of the room where it fits ("Übung · HS 22", an iPad's); null: none. */
  kind: string | null;
  /**
   * A course that begins later, of a module the box names already: where lines run short, its start alone stands for it, on its
   * dashed bar, under the module's name. A later course of another module keeps its name: every box names its module.
   */
  later?: boolean;
}

/** A module in a shared box: its name once, then a line per session with its room. */
export interface ParallelGroup {
  /** Indexes of the entries it stands for. */
  members: number[];
  /** The name and, for a single session, its room or note (`boxContent`); a later course's start alone has no name. */
  content: BoxContent;
  /** Per member of a module with several sessions here, its room on a line of its own (empty: the sheet says it). */
  details: string[][];
}

/**
 * How a shared box shortens: every entry the same way, never one built differently from its siblings ("Mathe · Kupferbau, HS
 * 25" without its kind beside two rooms with theirs read as a mistake, review 17.11.). `rooms`: each room on lines of its own,
 * after the name on its line, or only in the list a tap opens; `kinds`: the kind ahead of each room ("Übung · HS 22", an iPad's);
 * `codes`: every module's code; `later`: a course that begins later headed by its name (else its start alone).
 */
interface Form {
  rooms: 2 | 1 | 0;
  kinds: boolean;
  codes: boolean;
  later: boolean;
}

/**
 * What matters most, first: the rooms of this week's sessions, then their kinds, then the codes, then the name of a course
 * that begins later (it shrinks first, down to its start: "Mathe", "HS 9", "ab 13.01." on an iPhone, where "Mathe",
 * "Tutorium", "ab 13.01." dropped this week's room, review 17.11.).
 */
const FORMS: readonly Form[] = [2, 1, 0]
  .flatMap((rooms) =>
    [true, false].flatMap((kinds) =>
      [true, false].flatMap((codes) => [true, false].map((later) => ({ rooms, kinds, codes, later }) as Form)),
    ),
  )
  .filter((form) => form.rooms === 2 || !form.kinds);

/**
 * What a shared box (`ParallelBox`) says: each module by its name (Philip, 16.11.: every box names its module, no legend),
 * with its code, and each session's room under it in the grid's form (`style`), on an iPad with its kind ahead ("Übung · HS 22"),
 * else after the name on its line, else only in the list a tap opens: the richest `Form` in which every entry fits, all of them
 * alike. Sessions of one module as planned share its name (three groups of an Übung read "Jahresabschluss", "HS 22", "HS 23",
 * "HS 24"); a cancelled one or a course that begins later stands apart with its own name and "Fällt aus" or "ab 13.01."
 * (`ParallelEntry.key`). Where not every name fits whole, as many as do and "+n" for the rest (`moreLine`). Nothing is cut with "…"
 * (Philip, 11.11.). `scale`: the size the box draws its text at over the 12 pt `textWidth` measures (`textScale("small",
 * fontScale)`): the text is measured against the width over it, and its lines, which grow with it, counted at that size.
 */
export function parallelLayout(
  entries: readonly ParallelEntry[],
  width: number,
  height: number,
  style: RoomStyle,
  scale = 1,
): ParallelLayout {
  return parallelSet(
    entries,
    (width - parallelFrame(width).inset) / scale,
    Math.max(1, Math.floor((height - around(groupsOf(entries).length)) / (PARALLEL_LINE * scale))),
    style,
  );
}

/** The modules a shared box names; the line under them counts the sessions it doesn't (`moreLine`). */
export interface ParallelLayout {
  groups: ParallelGroup[];
}

/** The line under a shared box's names for the sessions it doesn't name. */
export interface MoreLine {
  /** "+2 weitere" where the line holds it whole, else "+2". */
  text: string;
  /** What VoiceOver says for it: "2 weitere Termine". */
  label: string;
}

/**
 * The line for the `sessions` a shared box holds that its `groups` don't name; null where it names them all. Drawn in a name's
 * weight and colour, it groups with the names above it: in the room's grey under "HS 22", "+2" read as two more rooms (review
 * 18.11.). The word stands where the line, `width` wide (measured at 12 pt, as `textWidth`), holds it at its size; it has a
 * line of its own, so no name ever gives way to it.
 */
export function moreLine(groups: readonly ParallelGroup[], sessions: number, width: number): MoreLine | null {
  const hidden = sessions - groups.reduce((sum, group) => sum + group.members.length, 0);
  if (hidden <= 0) return null;
  const words = `+${hidden} ${plural(hidden, "weiterer", "weitere")}`;
  return {
    text: textWidth(words, "semibold") <= width ? words : `+${hidden}`,
    label: count(hidden, "weiterer Termin", "weitere Termine"),
  };
}

/**
 * What a shared box says whose `sessions` all fall out and whose names don't fit beside "Fällt aus": how many where the line,
 * `width` wide (measured at 12 pt, as `textWidth`), holds it, else the words alone, as a phone's column does.
 */
export function allOffLine(sessions: number, width: number): string {
  const words = `${sessions} fallen aus`;
  return textWidth(words, "semibold") <= width ? words : "Fällt aus";
}

/**
 * `parallelLayout` for `lines` lines of text `text` wide (measured at 12 pt, as `textWidth`): what the large widget's shared box
 * says, whose frame and lines are the widget's own (`widgets/weekShared.ts`).
 */
export function parallelSet(
  entries: readonly ParallelEntry[],
  text: number,
  lines: number,
  style: RoomStyle,
): ParallelLayout {
  const modules = groupsOf(entries);
  const heads: Heads = new Map();
  for (const form of formsFor(entries)) {
    const laid = layoutAs(entries, modules, text, form, style, heads);
    if (laid && laid.used <= lines) return { groups: laid.groups };
  }
  // Not every name fits: as many whole names as do, in order, and "+n" for the rest (a name cut to "Jahres- / ab-" named nothing),
  // those said in the richest form that fits them, alike.
  const least = FORMS[FORMS.length - 1]!;
  const room = lines - 1;
  let count = 0;
  for (let used = 0; count < modules.length; count++) {
    used += groupAs(entries, modules[count]!, text, least, style, heads)?.used ?? Infinity;
    if (used > room) break;
  }
  if (!count) {
    // Not even the first name fits whole: the first module's first whole words in the lines there are (one whose first word
    // fits: "Global" where "Jahresab-" would stand alone), and "+n" for the others. Not one set apart by its note ("Fällt aus",
    // "ab 13.01."), which under its name alone reads as planned.
    for (const members of modules) {
      if (entries[members[0] ?? 0]?.note) continue;
      const name = firstWords(entries[members[0] ?? 0]?.name ?? "", text, Math.max(1, room));
      if (name.length)
        return {
          groups: [
            {
              members,
              content: {
                code: false,
                head: null,
                name,
                kind: null,
                note: null,
                room: null,
                roomInline: null,
                used: name.length,
              },
              details: [],
            },
          ],
        };
    }
    return { groups: [] };
  }
  const shown = modules.slice(0, count);
  for (const form of formsFor(shown.flat().map((i) => entries[i]!))) {
    const laid = layoutAs(entries, shown, text, form, style, heads);
    if (laid && laid.used <= room) return { groups: laid.groups };
  }
  return { groups: [] };
}

/**
 * What a shared box asks of the hours it spans (`crowdedScale`), at `width`: `must`, every module's name whole (at most three
 * lines each) and the note of a session set apart ("Fällt aus"; for a course that begins later its start); `want`, each
 * session's room on lines under it as well, in the grid's form; at the size the box draws its text (`parallelLayout`'s `scale`).
 */
export function parallelNeed(
  entries: readonly ParallelEntry[],
  width: number,
  style: RoomStyle,
  scale = 1,
): { must: number; want: number } {
  const text = (width - parallelFrame(width).inset) / scale;
  const modules = groupsOf(entries);
  const heads: Heads = new Map();
  const total = (form: Form) => layoutAs(entries, modules, text, form, style, heads)?.used ?? 0;
  const must = total(FORMS[FORMS.length - 1]!);
  const want = Math.max(must, total({ rooms: 2, kinds: false, codes: false, later: true }));
  return {
    must: around(modules.length) + must * PARALLEL_LINE * scale,
    want: around(modules.length) + want * PARALLEL_LINE * scale,
  };
}

/** The forms that differ for these entries, richest first: codes only where every module has one, kinds where some session has one. */
function formsFor(entries: readonly ParallelEntry[]): Form[] {
  const codes = entries.every((entry) => entry.code);
  const kinds = entries.some((entry) => entry.kind && entry.room && !entry.note);
  const later = entries.some((entry) => entry.later);
  return FORMS.filter((form) => (codes || !form.codes) && (kinds || !form.kinds) && (later || form.later));
}

/** The entries by key, in the order they first appear. */
function groupsOf(entries: readonly ParallelEntry[]): number[][] {
  const groups = new Map<string, number[]>();
  entries.forEach((entry, i) => groups.set(entry.key, [...(groups.get(entry.key) ?? []), i]));
  return [...groups.values()];
}

/** Every module in `form`, and the lines they take; null where one can't be said that way. */
function layoutAs(
  entries: readonly ParallelEntry[],
  modules: readonly number[][],
  text: number,
  form: Form,
  style: RoomStyle,
  heads: Heads,
): { groups: ParallelGroup[]; used: number } | null {
  const groups: ParallelGroup[] = [];
  let used = 0;
  for (const members of modules) {
    const laid = groupAs(entries, members, text, form, style, heads);
    if (!laid) return null;
    groups.push(laid.group);
    used += laid.used;
  }
  return { groups, used };
}

/** One module in `form`, in the fewest lines; null where it can't be said that way (its code, its room's kind, a room inline). */
function groupAs(
  entries: readonly ParallelEntry[],
  members: readonly number[],
  text: number,
  form: Form,
  style: RoomStyle,
  heads: Heads,
): { group: ParallelGroup; used: number } | null {
  const first = entries[members[0] ?? 0];
  if (!first) return null;
  const note = first.note;
  if (note && first.later && !form.later) {
    const set = noteSet(note.text, text, note.face);
    if (!set) return null;
    const content: BoxContent = {
      code: false,
      head: null,
      name: [],
      kind: null,
      note: set,
      room: null,
      roomInline: null,
      used: set.length,
    };
    return { group: { members: [...members], content, details: [] }, used: set.length };
  }
  const code = form.codes ? first.code : null;
  const key = `${members[0]}|${code ?? ""}`;
  if (!heads.has(key)) heads.set(key, headOf(first, code, text, style));
  const head = heads.get(key) ?? null;
  if (!head || (code && !head.code)) return null;
  if (note || form.rooms === 0)
    return { group: { members: [...members], content: head, details: [] }, used: head.used };
  const rooms = members.map((i) => entries[i]!);
  if (form.rooms === 1) {
    // After the name on its line: one room only, the whole line at the box's size to the eye.
    const room = rooms.length === 1 && first.room ? roomFit(first.room, text, "regular", style) : null;
    if (rooms.length > 1 || (first.room && !room)) return null;
    if (!room) return { group: { members: [...members], content: head, details: [] }, used: head.used };
    const last = head.head ? `${first.code} ${head.head}` : (head.name[head.name.length - 1] ?? "");
    const inline = partRuns([last, room])[1] ?? "";
    if (textWidth(last, "semibold") + textWidth(inline, "regular") > text / UNSEEN) return null;
    return { group: { members: [...members], content: { ...head, roomInline: inline }, details: [] }, used: head.used };
  }
  const details: string[][] = [];
  for (const entry of rooms) {
    if (!entry.room) {
      details.push([]);
      continue;
    }
    const kind = form.kinds ? entry.kind : null;
    const set = roomSet(entry.room, text, "regular", ROOM_LINES, style, kind);
    // Its kind ahead, as every other room's; a room no form of which fits the box is left to the list a tap opens.
    if (kind && set && set.rank < 2) return null;
    details.push(set?.lines ?? []);
  }
  const used = head.used + details.reduce((sum, lines) => sum + lines.length, 0);
  if (rooms.length === 1)
    return {
      group: {
        members: [...members],
        content: { ...head, room: details[0]?.length ? details[0] : null, used },
        details: [],
      },
      used,
    };
  return { group: { members: [...members], content: head, details }, used };
}

/** A module's name heading its lines, with or without its code, in a box: worked out once per box and code. */
type Heads = Map<string, BoxContent | null>;

/**
 * A module's name, with its code where given and its note ("Fällt aus", "ab 13.01."), in the fewest lines: the name whole in at
 * most `SHARED_NAME_LINES`, a longer title by its first words in those, without its code; null where not even its first word
 * fits. Where the column holds no pieces of four letters of a word (an iPhone SE's shared box, 50 pt, for "abschluss", 59 pt),
 * it breaks at shorter ones ("Jahres-", "ab-", "schluss", `boxContent`): nothing else in the box names the module.
 */
function headOf(first: ParallelEntry, code: string | null, text: number, style: RoomStyle): BoxContent | null {
  const note = first.note ? noteSet(first.note.text, text, first.note.face) : null;
  // A session set apart by its note says it, or the box counts it into "+n": under its name alone it read as one as planned.
  if (first.note && !note) return null;
  if (nameLineCount(first.name, text) > SHARED_NAME_LINES) {
    if (code) return null;
    const name = firstWords(first.name, text, SHARED_NAME_LINES);
    if (!name.length) return null;
    return {
      code: false,
      head: null,
      name,
      kind: null,
      note,
      room: null,
      roomInline: null,
      used: name.length + (note?.length ?? 0),
    };
  }
  for (let lines = 1; lines <= SHARED_NAME_LINES + 1; lines++) {
    const content = boxContent({
      code,
      shortCode: code ? (first.shortCode ?? null) : null,
      name: first.name,
      room: null,
      style,
      note: [],
      noteFace: "regular",
      kind: null,
      width: text,
      lines,
    });
    if (whole(content, first.name) && (!code || content.code))
      return note ? { ...content, note, used: content.used + note.length } : content;
  }
  return null;
}

/** A name's first whole words in pieces of four letters, else at shorter ones (`nameHead`): a shared box names what it can. */
function firstWords(name: string, text: number, max: number): string[] {
  const words = nameHead(name, text, "semibold", max);
  return words.length ? words : nameHead(name, text, "semibold", max, 1);
}

/** The content names `name` in one of its forms, whatever the line breaks and syllable hyphens. */
function whole(content: BoxContent, name: string): boolean {
  const letters = (text: string) => text.replace(/[-\s]/g, "");
  const read = letters([content.head ?? "", ...content.name].join(""));
  return nameForms(name).some((form) => letters(form) === read);
}

/**
 * A note set alone ("ab 13.01."), whole words, shrinking a little where the estimate was short; null where no line holds a word
 * of it ("ab 13.01." is one word, 52 pt, set into an iPhone's 40 pt for text).
 */
function noteSet(text: string, width: number, face: Face): string[] | null {
  const lines = boxLines(text, width, face);
  if (lines.length === 1 && linesFit(lines, width, face)) return lines;
  const shrunk = boxLines(text, width / SHRINK, face);
  if (linesFit(shrunk, width / SHRINK, face)) return shrunk;
  if (linesFit(lines, width, face)) return lines;
  // The chat's word on a time takes two lines ("ab", "14:30 ⓘ") before its class goes unnamed.
  const apart = boxLines(text, width, face, false);
  return linesFit(apart, width, face) ? apart : null;
}
