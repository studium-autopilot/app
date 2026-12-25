/** The drawn day as one band: where each class lies in it, and what its cell can say. */
import { textWidth, time } from "../../../../ui/text";
import { TYPE } from "../../../../ui/tokens";
import { extraKind, lanesOf } from "../blocks";
import type { Block, Day } from "../dayTypes";
import { doorShort, needsBuilding } from "../door";
import { nameForms } from "../nameForms";
import type { Poster } from "./usePoster";

export interface Cell {
  block: Block;
  left: number;
  top: number;
  width: number;
  height: number;
  lead: boolean;
  past: boolean;
  name: string | null;
  /** Its room, "fällt aus", "jetzt". */
  second: string | null;
  /** Unsure beside classes that are certain, with room after it: "je nach Gruppe" stands there, or it would seem to mean them all. */
  aside: boolean;
}

export interface Ribbon {
  cells: readonly Cell[];
  height: number;
  /** When each stretch of classes begins and when the day ends: a clock time where something happens, not every second hour. */
  times: readonly { left: number; text: string }[];
  /** The last class's end, at its right edge; null where the last start leaves no room. */
  ends: { right: number; text: string } | null;
  now: number | null;
  /** "je nach Gruppe" over the stretches whose every class may be another group's. */
  unsure: readonly { left: number; width: number }[];
  /** The blocks whose cell says all there is to say. */
  said: ReadonlySet<string>;
}

export const CELL = { pad: 5, border: 1.5, gap: 2, name: 16, second: 15 } as const;
/** The wait before the first class belongs in the picture while it isn't longer than this, or where that class is alone. */
const WAIT = 120;
const LEAST_SPAN = 180;
const LEAST_HEIGHT = 48;
/** A class without a parallel one stands as tall as two lanes, not as four: a white slab outweighed the field's number. */
const MOST_HEIGHT = 74;
/** The labels are set without a box of their own: what a font may run wider than the estimate. */
const SLACK = 1.12;
/** The same for a word in its cell, which is cut at the cell's edge. */
const WIDER = 1.03;

/** Whether it is over: only today's classes can be. */
export const isPast = (day: Day, block: Block) => day.date === day.today && block.timed && block.end <= day.minute;

export function ribbonOf(day: Day, { width, meta, small }: Pick<Poster, "width" | "meta" | "small">): Ribbon | null {
  const timed = day.blocks.filter((block) => block.timed);
  const [first] = timed;
  if (!first) return null;
  const begins = Math.min(...timed.map((block) => block.start));
  const today = day.date === day.today;
  const waits = today && day.minute < begins && (begins - day.minute <= WAIT || timed.length === 1);
  // Of another day's only class the field has said everything already.
  if (timed.length === 1 && !today) return null;
  const from = waits ? day.minute : begins;
  const to = Math.max(from + LEAST_SPAN, ...timed.map((block) => block.end));
  const x = (minute: number) => ((minute - from) / (to - from)) * width;

  const label = textWidth("je nach Gruppe", "regular", TYPE.small * small) * SLACK;
  const stretches = stretchesOf(timed);
  const two = CELL.name * meta + CELL.second * small + CELL.pad;
  const one = CELL.name * meta + CELL.pad;
  const lanes = stretches.map((stretch) => lanesOf(stretch));
  const height = Math.max(
    LEAST_HEIGHT * Math.max(1, meta),
    ...lanes.map((rows) => {
      const of = rows[0]?.of ?? 1;
      return of * (rows.every(({ block }) => isPast(day, block)) ? one : two) + (of - 1) * CELL.gap;
    }),
  );
  const cells = lanes.flatMap((rows, i) => {
    const mixed = rows.some((row) => row.block.unsure) && rows.some((row) => !row.block.unsure);
    const next = stretches[i + 1]?.[0];
    const free = (next ? x(next.start) : width) - Math.max(...rows.map((row) => x(row.block.end)));
    return rows.map(({ block, lane, of }): Cell => {
      const lanesHeight = Math.min(height, Math.max(MOST_HEIGHT * Math.max(1, meta), of * two + (of - 1) * CELL.gap));
      const tall = (lanesHeight - (of - 1) * CELL.gap) / of;
      const wide = Math.max(1, x(block.end) - x(block.start) - CELL.gap);
      const room = wide - 2 * CELL.pad - (block.off || block.unsure ? 2 * CELL.border : 0);
      const fits = (text: string, size: number, face: "regular" | "semibold") =>
        textWidth(text, face, size) * WIDER <= room;
      const past = isPast(day, block);
      const lead = block.key === day.lead?.key;
      const late = block.start !== rows[0]?.block.start ? `${time(block.start)} ` : "";
      const words = past
        ? []
        : lead && day.moment === "running"
          ? ["jetzt"]
          : block.off
            ? ["fällt aus", "aus"]
            : placeForms(block, late);
      return {
        block,
        left: x(block.start),
        top: height - lanesHeight + lane * (tall + CELL.gap),
        width: wide,
        height: tall,
        lead,
        past,
        name: nameForms(block.name).find((form) => fits(form, TYPE.meta * meta, "semibold")) ?? null,
        second: words.find((word) => word && fits(word, TYPE.small * small, "regular")) ?? null,
        aside: block.unsure && mixed && !past && !lead && free >= label + CELL.pad,
      };
    });
  });
  const { brackets, under } = bracketsOf(day, stretches, x, label, width);
  return {
    cells,
    height,
    ...timesOf(stretches, x, width, small),
    now: today && day.minute >= from && day.minute <= to ? x(day.minute) : null,
    unsure: brackets,
    said: new Set(
      cells
        .filter((cell) => saysAll(cell) && (!cell.block.unsure || cell.aside || cell.lead || under.has(cell.block.key)))
        .map((cell) => cell.block.key),
    ),
  };
}

/** A class's room, longest first: with its building where the number alone could be anywhere, and with what kind of class it is. */
function placeForms(block: Block, late: string): string[] {
  const { door } = block;
  const room = door ? doorShort(door) : (block.place ?? "");
  const whole = door && needsBuilding(door) ? `${room}, ${door.building}` : room;
  const kind = extraKind(block);
  const both = kind ? [`${late}${[whole, kind].filter(Boolean).join(", ")}`] : [];
  return [...both, `${late}${whole}`, `${late}${room}`, room, door?.number ?? ""];
}

/**
 * A cell has the name and the room; anything beyond them (a change, the chat's word) and what it has no room for (a building the
 * number needs, that it is an exercise) takes a line of its own (`programmeOf`).
 */
function saysAll({ block, name, second, lead, past }: Cell): boolean {
  if (lead || past) return true;
  if (!name) return false;
  const kind = extraKind(block);
  if (kind && !second?.includes(kind)) return false;
  if (block.off) return second !== null;
  const { door } = block;
  if (door?.building && needsBuilding(door) && !second?.includes(door.building)) return false;
  return (second !== null || !block.place) && !block.state && !block.was && !block.chat;
}

/** The blocks in stretches without a gap inside one: what overlaps shares the band's height. */
function stretchesOf(blocks: readonly Block[]): Block[][] {
  const result: Block[][] = [];
  let end = -1;
  for (const block of blocks) {
    const last = result[result.length - 1];
    if (last && block.start < end) last.push(block);
    else result.push([block]);
    end = Math.max(end, block.end);
  }
  return result;
}

const TIME_GAP = 6;

function timesOf(stretches: readonly Block[][], x: (minute: number) => number, width: number, small: number) {
  const wide = (text: string) => textWidth(text, "regular", TYPE.small * small) * SLACK;
  const times: { left: number; text: string }[] = [];
  let taken = -TIME_GAP;
  for (const [block] of stretches) {
    if (!block) continue;
    const text = time(block.start);
    const left = Math.min(x(block.start), width - wide(text));
    if (left < taken + TIME_GAP) continue;
    times.push({ left, text });
    taken = left + wide(text);
  }
  const all = stretches.flat();
  const last = Math.max(...all.map((block) => block.end));
  const text = time(last);
  const known = all.some((block) => block.ends && block.end === last);
  const ends = known && x(last) - wide(text) >= taken + TIME_GAP ? { right: width - x(last), text } : null;
  return { times, ends };
}

/**
 * A bracket over each stretch whose every class is unsure. Two whose words would touch become one, unless a certain class lies
 * between them, which it would then seem to mean too: that stretch goes without, and its classes take a line (`programmeOf`).
 */
function bracketsOf(
  day: Day,
  stretches: readonly Block[][],
  x: (minute: number) => number,
  label: number,
  width: number,
) {
  const brackets: { left: number; width: number }[] = [];
  const under = new Set<string>();
  let certain = false;
  for (const stretch of stretches) {
    if (!stretch.every((block) => block.unsure && !isPast(day, block))) {
      certain = true;
      continue;
    }
    const start = Math.min(...stretch.map((block) => x(block.start)));
    const end = Math.max(...stretch.map((block) => x(block.end))) - CELL.gap;
    // The words may be wider than the class: at the band's end they begin before it.
    const left = Math.max(0, Math.min(start, width - label));
    const last = brackets[brackets.length - 1];
    const touches = last !== undefined && left < last.left + last.width + TIME_GAP;
    if (touches && certain) continue;
    if (touches) last.width = Math.max(last.width, end - last.left);
    else brackets.push({ left, width: Math.max(label, end - left) });
    for (const block of stretch) under.add(block.key);
    certain = false;
  }
  return { brackets, under };
}
