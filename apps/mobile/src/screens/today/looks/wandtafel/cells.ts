/**
 * What each day of the board's week has written in it, line by line. The lines are set here and not by the text engine, so the
 * height of every hour's row is known before it is drawn: the five days stay level, and the board can open another day smoothly.
 */
import type { IsoDate } from "@studium-autopilot/core";
import { syllables, textWidth, time, timeRange } from "../../../../ui/text";
import type { Block } from "../dayTypes";
import { shortSpan } from "../blocks";
import { doorShort } from "../door";
import { nameForms } from "../nameForms";
import { roomLine } from "./roomLine";

export type LineKind = "fold" | "name" | "meta";

/** Sizes in points at the default text size; all of them grow as `small` does. */
export const LINE: Readonly<Record<LineKind, { size: number; height: number }>> = {
  fold: { size: 11, height: 13 },
  name: { size: 13, height: 17 },
  meta: { size: 12, height: 15 },
};

export interface Line {
  text: string;
  kind: LineKind;
  /** `name`: in its module's chalk. */
  tone: "name" | "soft" | "amber";
  strike?: boolean;
}

/** A class as its day's column writes it. */
export interface Entry {
  key: string;
  /** Null for a word of the day itself ("frei") or of several classes ("je nach Gruppe"). */
  block: Block | null;
  /** Over: written in soft ivory, without its colour. */
  past: boolean;
  lines: readonly Line[];
}

export interface WeekDay {
  date: IsoDate;
  blocks: readonly Block[];
  /** A day off by its name, "frei" in a break; null on a day of lectures. */
  free: string | null;
}

/** A longer line of the open day may run that much over: it is drawn so much smaller unseen (`Txt fit`), a short one is not. */
const OVER = 1.03;

const wide = (text: string, width: number, kind: LineKind) =>
  textWidth(text, kind === "meta" ? "regular" : "semibold", LINE[kind].size) <= width * (kind === "fold" ? 1 : OVER);

/** A word over two lines at the first syllable that leaves both short enough: "Jahres-" over "abschluss". */
function broken(word: string, width: number, kind: LineKind): string[] | null {
  const parts = syllables(word);
  for (let i = 1; i < parts.length; i++) {
    const head = `${parts.slice(0, i).join("").replace(/-$/, "")}-`;
    const tail = parts.slice(i).join("");
    if (head.length > 4 && wide(head, width, kind) && wide(tail, width, kind)) return [head, tail];
  }
  return null;
}

/** `text` on as few lines of `width` as its words allow; null where a word doesn't fit even in two parts. */
export function setLines(text: string, width: number, kind: LineKind): string[] | null {
  const lines: string[] = [];
  for (const word of text.split(" ")) {
    const last = lines[lines.length - 1];
    if (last !== undefined && wide(`${last} ${word}`, width, kind)) lines[lines.length - 1] = `${last} ${word}`;
    else if (wide(word, width, kind)) lines.push(word);
    else {
      const parts = broken(word, width, kind);
      if (!parts) return null;
      lines.push(...parts);
    }
  }
  return lines;
}

/** A name in at most `most` lines: whole where it can stand, else its first word, else that word shortened. */
export function nameLines(name: string, width: number, most: number, kind: LineKind): string[] {
  const whole = setLines(name, width, kind);
  if (whole && whole.length <= most) return whole;
  const [first = name] = name.split(" ");
  const parts = most > 1 && !wide(first, width, kind) ? broken(first, width, kind) : null;
  if (parts) return parts;
  const forms = nameForms(name);
  const short = forms.slice(1).find((form) => wide(form, width, kind));
  return [short ?? forms[forms.length - 1] ?? name];
}

/** Words that must stand whole: over as many lines as they need, or `else` where one is wider than the column. */
const words = (text: string, width: number, kind: LineKind, other: string) =>
  setLines(text, width, kind) ?? setLines(other, width, kind) ?? [other];

interface Column {
  /** The room for a line's text at the default text size. */
  width: number;
  /** A low phone: a line less where a fact stands in another one too. */
  dense: boolean;
  past: (block: Block) => boolean;
  lit: ReadonlySet<string | undefined>;
}

/** A class in a folded day: its name and what changed. */
function folded(block: Block, most: number, { width, past }: Column): Entry {
  const over = past(block);
  const name = nameLines(block.name, width, block.exam ? Math.max(2, 2 * most) : most, "fold");
  const lines: Line[] = name.map((text) => ({ text, kind: "fold", tone: over ? "soft" : "name", strike: block.off }));
  const amber = (text: string, other: string) =>
    lines.push(...words(text, width, "fold", other).map((line): Line => ({ text: line, kind: "fold", tone: "amber" })));
  if (block.off) amber("fällt aus", "aus");
  else if (block.door && block.before) {
    amber(doorShort(block.door), "neuer Raum");
    const old = setLines(doorShort(block.before), width, "fold");
    if (old) lines.push(...old.map((text): Line => ({ text, kind: "fold", tone: "soft", strike: true })));
  } else if (block.was) amber(timeRange(block.start, undefined), "neue Zeit");
  else if (block.state) amber(block.state, "neu");
  return { key: block.key, block, past: over, lines };
}

/** A class in the open day: its name, when, where, and what changed; what is over keeps its name and time. */
function opened(block: Block, { width, dense, past, lit }: Column): Entry {
  const over = past(block);
  const lines: Line[] = nameLines(block.name, width, 3, "name").map((text) => ({
    text,
    kind: "name",
    tone: over ? "soft" : "name",
    strike: block.off,
  }));
  const add = (text: string | null | undefined | false, tone: Line["tone"] = "soft", strike = false) => {
    if (!text) return;
    for (const line of setLines(text, width, "meta") ?? [text]) lines.push({ text: line, kind: "meta", tone, strike });
  };
  const { door, before, off } = block;
  const when = block.timed ? shortSpan(block) : "";
  const start = block.timed ? time(block.start) : "";
  if (over) add(when);
  else if (lit.has(block.key) && !dense) {
    add(when);
    add(off ? null : door ? doorShort(door) : block.place, before ? "amber" : "soft");
  } else if (dense) {
    const what = off ? block.state : door ? doorShort(door) : block.place;
    add(`${start} ${what ?? ""}`.trim(), before || block.was ? "amber" : "soft");
    if (!off && !before) add(block.state, "amber");
  } else {
    // A lecture is what a class is unless it says otherwise.
    const kind = block.kind === "Vorlesung" ? null : block.kind;
    add([when, kind].filter(Boolean).join(" "), block.was ? "amber" : "soft");
    add(block.was, "soft");
    if (!off) {
      const whole = door ? [doorShort(door), door.building].filter(Boolean).join(", ") : block.place;
      const one = setLines(whole ?? "", width, "meta")?.length === 1;
      // "Raum 037, Brechtbau" over two lines breaks between the two, never inside one.
      for (const part of one || !door ? [whole] : [doorShort(door), door.building])
        add(part, before ? "amber" : "soft");
    }
    add(block.group);
    // A moved room says itself, old and new; the other states are words.
    if (!before) add(block.state, "amber");
  }
  if (before && !over) add(before.building === door?.building ? doorShort(before) : roomLine(before), "soft", true);
  // As the board writes every room, the number never on a line of its own.
  add(block.chat?.replace(/Hörsaal (?=\S)/g, "HS\u00a0"));
  if (block.unsure) add("je nach Gruppe");
  return { key: block.key, block, past: over, lines };
}

const note = (key: string, text: string, { width }: Column, open: boolean): Entry => {
  const kind = open ? "meta" : "fold";
  return {
    key,
    block: null,
    past: false,
    lines: nameLines(text, width, 3, kind).map((line) => ({ text: line, kind, tone: "soft" })),
  };
};

/** A day's hours as the board rules them: two at a time, as lectures lie. */
export const rowOf = (block: Block) => Math.floor(block.start / 120);

/** What a day writes into the row of `hour`. */
export function entriesOf(day: WeekDay, row: number, first: boolean, open: boolean, column: Column): Entry[] {
  const blocks = day.blocks.filter((block) => rowOf(block) === row);
  if (!day.blocks.length) {
    if (!first) return [];
    const text = day.free ?? (open ? "Keine Veranstaltung" : null);
    return text ? [note("free", text, column, open)] : [];
  }
  if (open) return blocks.map((block) => opened(block, column));
  const sure = blocks.filter((block) => !block.unsure);
  const unsure = blocks.filter((block) => block.unsure);
  const most = blocks.length > 2 || column.dense ? 1 : 2;
  return [
    ...[...sure, ...unsure].map((block) => folded(block, most, column)),
    ...(unsure.length ? [note("group", "je nach Gruppe", column, false)] : []),
  ];
}
