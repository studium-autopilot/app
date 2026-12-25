/** Where the face's marks stand: plain angles and lengths, so they test without a drawing. Angles run clockwise from the top. */
import { monthShort, textWidth } from "../../../../ui/text";
import { lanesOf } from "../blocks";
import type { Block, Day, HorizonDay } from "../dayTypes";

export interface Mark {
  angle: number;
  /** Its outer end, from the centre. */
  outer: number;
  length: number;
  thick: number;
  colour: string;
  /** Only its outline: a class that falls out. */
  hollow?: boolean;
}

export interface RingLabel {
  text: string;
  angle: number;
  /** Something is on there: darker than the rest. */
  strong: boolean;
  colour?: string;
  /** Its room in points, so that no two overlap. */
  width: number;
}

/** What the marks are painted with, for a light and a dark face. */
export interface RingPaint {
  rail: string;
  amber: string;
  exam: string;
  now: string;
  /** A day without anything on. */
  plain: string;
  lift: (colour: string) => string;
  /** A class that is over. */
  past: (colour: string) => string;
}

/** One turn of the hour hand. */
export const TURN = 12 * 60;
const STEP = 5;
const HOUR = 60;
const DAY = 24 * HOUR;
/** The lectures' day; the face turns to other hours only for a class or a moment outside them. */
const FIRST = 8 * HOUR;

/** From this text scale on the figures need room the ring doesn't have for all of them. */
export const LARGE = 1.15;

/** The hand reaches this far over the ring. */
const RIM = 7;
/** From the ring's inner end to the middle of the figures, and from there to the room inside. */
const FIGURE = 12;
export const FIGURE_LINE = 16;

export const outerOf = (size: number) => size / 2 - RIM;
export const lengthOf = (size: number) => Math.round(size * 0.08);
/** The radius the figures stand on. */
export const figuresOf = (size: number, scale = 1) => outerOf(size) - lengthOf(size) - FIGURE * scale;
/** The radius of the room inside the figures. */
export const innerOf = (size: number) => figuresOf(size) - FIGURE_LINE / 2;
/** How wide a line may be whose far edge lies `y` from the centre. */
export const chord = (radius: number, y: number) => 2 * Math.sqrt(Math.max(0, radius * radius - y * y));

export const angleOf = (minute: number) => ((minute % TURN) / TURN) * 360;

/** The first hour on the face, in minutes: 8, unless a class or now lies before it, or a class ends after 20. */
export function firstHour(day: Pick<Day, "blocks" | "away" | "minute">): number {
  const timed = day.blocks.filter((block) => block.timed);
  const starts = timed.map((block) => block.start);
  // A moment in the night doesn't turn the face: the hand would stand among hours nobody has a class at.
  if (day.away === 0 && day.minute >= FIRST - 2 * HOUR) starts.push(day.minute);
  const first = Math.floor(Math.min(FIRST, ...starts) / HOUR) * HOUR;
  if (first < FIRST) return first;
  const last = Math.ceil(Math.max(0, ...timed.map((block) => block.end)) / HOUR) * HOUR;
  return Math.max(FIRST, Math.min(last, DAY) - TURN);
}

/** Every five minutes a tick, in its class's colour where one is on; parallel classes share the ring's width. */
export function hourMarks(day: Day, size: number, paint: RingPaint): Mark[] {
  const from = firstHour(day);
  const outer = outerOf(size);
  const length = lengthOf(size);
  const lanes = lanesOf(day.blocks.filter((block) => block.timed));
  return Array.from({ length: TURN / STEP }, (_, i) => from + i * STEP).flatMap((minute) => {
    const angle = angleOf(minute);
    const here = lanes.filter(({ block }) => block.start <= minute && minute < block.end);
    if (!here.length) {
      const whole = minute % HOUR === 0;
      return [{ angle, outer, length: length * (whole ? 0.62 : 0.36), thick: whole ? 2.5 : 1.5, colour: paint.rail }];
    }
    const past = day.away === 0 && minute + STEP <= day.minute;
    return here.map(({ block, lane, of }) => {
      const part = length / of;
      const colour = block.off ? paint.amber : paint.lift(block.colour);
      return {
        angle,
        outer: outer - lane * part,
        length: part - (of > 1 ? 2 : 0),
        thick: size * 0.0125,
        colour: past ? paint.past(colour) : colour,
        ...(block.off ? { hollow: true } : {}),
      };
    });
  });
}

/** The hand is now; the deadline of the drawn day stands at its minute. */
export function handMarks(day: Day, size: number, paint: RingPaint): Mark[] {
  const from = firstHour(day);
  const outer = outerOf(size);
  const length = lengthOf(size);
  const inside = (minute: number) => minute >= from && minute < from + TURN;
  const marks: Mark[] = [];
  const due = dueMinute(day);
  if (due !== null && inside(due))
    marks.push({ angle: angleOf(due), outer: outer + 3, length: length + 6, thick: 6, colour: paint.amber });
  if (day.away === 0 && inside(day.minute))
    marks.push({ angle: angleOf(day.minute), outer: outer + 5, length: length + 6, thick: 4.5, colour: paint.now });
  return marks;
}

function dueMinute({ deadline, date }: Day): number | null {
  if (!deadline || deadline.date !== date || !deadline.at) return null;
  const [hours = 0, minutes = 0] = deadline.at.split(":").map(Number);
  return hours * HOUR + minutes;
}

/** The hours, darker where a class begins or runs; at large text only every third, where a clock has its quarters. */
export function hourLabels(day: Day, scale: number): RingLabel[] {
  const from = firstHour(day) / HOUR;
  const on = (block: Block, hour: number) =>
    block.timed && block.start < (hour + 1) * HOUR && block.end > hour * HOUR && block.start >= (hour - 1) * HOUR;
  return Array.from({ length: 12 }, (_, i) => from + i)
    .filter((hour) => scale <= LARGE || hour % 3 === 0)
    .map((hour) => ({
      text: String(hour),
      angle: angleOf(hour * HOUR),
      strong: day.blocks.some(
        (block) => on(block, hour) || (block.timed && block.start <= hour * HOUR && block.end > hour * HOUR),
      ),
      width: textWidth(String(hour), "semibold") * scale,
    }));
}

type Slot = Omit<HorizonDay, "date" | "holiday" | "weekend" | "classes" | "dueFor">;

/** How a day's group of ticks closes against the next, in ticks, and the wider gap at the top, where the days begin and end. */
const GAP = 1.4;
const SEAM = 4;
/** At large text the first and the last label would meet there. */
const LARGE_SEAM = 9;

interface Slots {
  ticks: number;
  step: number;
  /** The first tick of the group `i`. */
  start: (i: number) => number;
}

function slotsOf(count: number, scale: number): Slots {
  const seam = scale > LARGE ? LARGE_SEAM : SEAM;
  const ticks = count > 24 ? 3 : count > 16 ? 5 : 6;
  const step = 360 / (count * (ticks + GAP) + seam);
  return { ticks, step, start: (i) => (i * (ticks + GAP) + (seam + GAP) / 2) * step };
}

/** Until it goes on: a day or a week a group of ticks, short where it is free, coloured where something is due, written or begins. */
export function countMarks(day: Day, size: number, scale: number, paint: RingPaint): Mark[] {
  const slots: readonly (Slot & { short: boolean })[] = day.horizon.length
    ? day.horizon.map((item) => ({ ...item, short: item.weekend || item.holiday !== null }))
    : day.weeks.map((week) => ({ ...week, short: false }));
  const { ticks, step, start } = slotsOf(slots.length, scale);
  const outer = outerOf(size);
  const length = lengthOf(size);
  const back = day.lead ? paint.lift(day.lead.colour) : paint.now;
  return slots.flatMap((slot, i) => {
    const colours = [
      ...(i === 0 ? [paint.now] : []),
      ...(slot.deadline ? [paint.amber] : []),
      ...(slot.exam && !(slot.back && day.lead?.exam) ? [paint.exam] : []),
      ...(slot.back ? [back] : []),
    ];
    const middle = Math.floor(ticks / 2);
    return Array.from({ length: ticks }, (_, n) => {
      // Another deadline than the next one is one amber tick in its day, as a deadline is on the hours' ring.
      const due = !colours.length && slot.due && n === middle;
      return {
        angle: start(i) + n * step,
        outer,
        length: slot.short && !colours.length && !due ? length * 0.45 : length,
        thick: size * 0.0135,
        // A day with two things on shares its ticks among them.
        colour: due ? paint.amber : (colours[Math.floor((n * colours.length) / ticks)] ?? paint.plain),
      };
    });
  });
}

/** The days' numbers with the month named where it changes; today, what is due and written and the day it goes on always. */
export function countLabels(day: Day, size: number, scale: number, paint: RingPaint): RingLabel[] {
  const radius = figuresOf(size, scale);
  const days = day.horizon.length > 0;
  const slots = days ? day.horizon : day.weeks;
  const { ticks, step, start } = slotsOf(slots.length, scale);
  const wanted = slots.flatMap((slot, i) => {
    const date = "date" in slot ? slot.date : slot.monday;
    const middle = start(i) + ((ticks - 1) / 2) * step;
    const number = Number(date.slice(8));
    const month = monthShort(Number(date.slice(5, 7)));
    const colour = slot.deadline ? paint.amber : slot.exam ? paint.exam : undefined;
    const goal = slot.back ? day.date : date;
    const named = i === 0 || slot.back || colour !== undefined;
    const first = days ? number === 1 : i > 0 && number <= 7;
    if (!days && !named && !first) return [];
    const text =
      i === 0
        ? "heute"
        : slot.back
          ? `${Number(goal.slice(8))}. ${monthShort(Number(goal.slice(5, 7)))}`
          : days
            ? first
              ? `1. ${month}`
              : String(number)
            : first
              ? month
              : `${number}. ${month}`;
    const width = textWidth(text, named ? "semibold" : "regular") * scale;
    const label: RingLabel = { text, angle: middle, strong: named || first, width, ...(colour ? { colour } : {}) };
    const alone = String(Number(goal.slice(8)));
    const short = slot.back ? { ...label, text: alone, width: textWidth(alone, "semibold") * scale } : null;
    return [{ label, short, rank: i === 0 ? 0 : slot.back ? 1 : first ? 2 : colour ? 3 : 4 }];
  });
  const placed: RingLabel[] = [];
  const free = (label: RingLabel) => placed.every((other) => apart(label, other, radius, FIGURE_LINE * scale));
  for (const { label, short } of [...wanted].sort((a, b) => a.rank - b.rank)) {
    // Where "13. Mär" has no room beside "heute", its number has.
    const fits = [label, short].find((form) => form && free(form));
    if (fits) placed.push(fits);
  }
  return placed.sort((a, b) => a.angle - b.angle);
}

/** The middle of a label: a wide one moves inwards at the sides, where its end would reach into the ring. */
export function labelAt(
  { angle, width }: Pick<RingLabel, "angle" | "width">,
  radius: number,
): { x: number; y: number } {
  const turn = (angle * Math.PI) / 180;
  const over = Math.max(0, width / 2 - 9) * Math.abs(Math.sin(turn));
  return { x: (radius - over) * Math.sin(turn), y: -(radius - over) * Math.cos(turn) };
}

function apart(a: RingLabel, b: RingLabel, radius: number, line: number): boolean {
  const one = labelAt(a, radius);
  const other = labelAt(b, radius);
  return Math.abs(one.x - other.x) >= (a.width + b.width) / 2 + 3 || Math.abs(one.y - other.y) >= line * 0.85;
}
