/**
 * The Studienreise's geometry, as Obsidian drew it (verlauf.js `bahnSchmal`, `bahnBreit`): the semesters as stations on a
 * winding path, the degree as its goal. A phone gets a snake, one study year per row with a turn at each end; a wide page a
 * wave, the stations alternating up and down (too many for a wave: a snake with more stations per row). Dates map onto the
 * path semester by semester, so today ("Du bist hier") and the milestones (diamonds) sit where they fall. Labels are placed so
 * none covers another, by an estimate of their width; where the pin's pill would leave a diamond nameless (two diamonds and today
 * in one month), the names go first and the pill finds another place. Only where nothing fits (larger text on a narrow phone) a
 * diamond keeps its place without a label (a tap on it names it). Pure numbers, so it is tested without a device.
 */
import { daysBetween, type IsoDate } from "@studium-autopilot/core";
import {
  freeIn,
  nameAll,
  RING_CLEAR,
  square,
  textWidth,
  type Box,
  type DiamondLabel,
  type NameScene,
} from "./journeyNames";
import { GOAL_RADIUS, labelHeight, LINE, pointAt, shape, STATION_RADIUS, type Point, type Track } from "./journeyTrack";

export type { Point } from "./journeyTrack";
export { type Box } from "./journeyNames";

export interface Segment {
  from: Point;
  to: Point;
}

/** Spacing of the dots of the path still ahead. */
const DOT_STEP = 9;
/** A diamond this close to a station moves on along the path, so the ring doesn't cover it. */
const CLEAR = 26;
/** Two diamonds next to each other on the path. */
const SPACING = 16;
/** What a diamond's name needs beside the pin over the distance that keeps the two marks apart. */
const NAME_ROOM = 12;
export interface JourneyStop {
  start: IsoDate;
  end: IsoDate;
  /** Name and figure under the station ("WS 26/27", "0 / 30 ECTS"). */
  lines: readonly [string, string];
}

export interface JourneyInput {
  width: number;
  /** Text scale (Dynamic Type), 1 at the default size. */
  scale: number;
  stops: readonly JourneyStop[];
  /** Degree and date at the goal ("B.Sc.", "30.09.29"). */
  goal: readonly [string, string];
  today: IsoDate;
  /** `date`: where the path draws it; `behind`: on the walked path before the pin (done, or over), by default when the date is. */
  milestones: readonly { key: string; date: IsoDate; label: string; behind?: boolean }[];
  /** Text of today's marker; null hides it. */
  pin: string | null;
}

export interface Spot extends Point {
  /** Distance along the path. */
  at: number;
  label: Box;
}

export interface JourneyLayout {
  mode: "snake" | "wave";
  width: number;
  height: number;
  stations: readonly Spot[];
  goal: Spot;
  /** The path behind today, as straight pieces. */
  walked: readonly Segment[];
  /** The path ahead, as dots, each with its distance. */
  dots: readonly (Point & { at: number })[];
  /** Today's marker: its tip, its distance along the path and its pill. */
  pin: (Point & { at: number; pill: Box }) | null;
  /**
   * A label reads from its box's left edge, centre or right edge: away from the station next to its diamond. `leader`: it stands
   * in the lane over the rings, tied to its diamond by a hairline.
   */
  diamonds: readonly (Point & { key: string; at: number; label: DiamondLabel | null })[];
}

// ---------- Placing ----------

/** Distance of a date on the path: semester i runs from station i to station i + 1. */
function distanceOf(stops: readonly JourneyStop[], t: Track, date: IsoDate): number {
  const first = stops[0];
  if (!first || date < first.start) return 0;
  for (let i = 0; i < stops.length; i++) {
    const stop = stops[i] as JourneyStop;
    if (date <= stop.end) {
      const share = Math.max(
        0,
        Math.min(1, (daysBetween(stop.start, date) + 0.5) / (daysBetween(stop.start, stop.end) + 1)),
      );
      const a = t.stops[i] as number;
      return a + share * ((t.stops[i + 1] as number) - a);
    }
  }
  return t.length;
}

/** `nameRoom`: how much further today moves back from a step ahead in its semester, tried where a diamond has no name without it. */
export function journeyLayout(input: JourneyInput, nameRoom = 0): JourneyLayout {
  const { width, scale, stops } = input;
  const n = stops.length;
  const lineWidth = (lines: readonly [string, string]) =>
    Math.max(textWidth(lines[0], scale), textWidth(lines[1], scale), 40);
  const labelWidth = Math.max(...stops.map((s) => lineWidth(s.lines)), lineWidth(input.goal));
  const { mode, track: t, height, below } = shape(width, n, scale, labelWidth);
  const labels = labelHeight(scale);
  const clampX = (left: number, w: number) => Math.max(0, Math.min(width - w, left));

  const spot = (i: number, lines: readonly [string, string], radius: number): Spot => {
    const at = t.stops[i] as number;
    const p = pointAt(t, at);
    const w = lineWidth(lines);
    const top = below[i] ? p.y + radius + 2 : p.y - radius - 2 - labels;
    return { ...p, at, label: { left: clampX(p.x - w / 2, w), top, width: w, height: labels } };
  };
  const stations = stops.map((s, i) => spot(i, s.lines, STATION_RADIUS));
  const goal = spot(n, input.goal, GOAL_RADIUS);

  const taken: Box[] = [
    ...stations.flatMap((s) => [square(s, RING_CLEAR), s.label]),
    square(goal, GOAL_RADIUS),
    goal.label,
  ];
  const freeOf = (occupied: readonly Box[]) => freeIn(width, height, occupied);

  // The pin stands beside a station's ring, never on it: a few days into a semester it moves to just past the ring.
  const offPinRing = (at: number) => {
    let d = at;
    for (const stop of t.stops)
      if (Math.abs(d - stop) < RING_CLEAR + 6) d = d >= stop ? stop + RING_CLEAR + 6 : stop - RING_CLEAR - 6;
    return Math.max(0, Math.min(t.length, d));
  };
  let pinAt = offPinRing(distanceOf(stops, t, input.today));
  // Diamonds first (their places are fixed): inside their semester off its rings (a semester's last day before the next
  // station, its first day after its own), off the pin and off each other. One that is done or over stays on the walked path
  // behind the pin, the rest ahead of it (review o2: a passed Orientierungsprüfung stood two semesters ahead); where its
  // semester has no room behind the pin (its first weeks), the pin moves on.
  const inSemester = (raw: number) => {
    const k = Math.max(
      0,
      Math.min(
        t.stops.length - 2,
        t.stops.findIndex((stop, i) => raw < (t.stops[i + 1] ?? Infinity) && raw >= stop),
      ),
    );
    const lo = (t.stops[k] as number) + CLEAR;
    const hi = Math.max(lo, (t.stops[k + 1] ?? t.length) - CLEAR);
    return { lo, hi, at: Math.min(Math.max(raw, lo), hi) };
  };
  // Not under the pin; on a wave, where names sit beside the path, not so close that its name touches the pin either.
  const near = mode === "wave" ? 24 : 18;
  const apart = mode === "wave" ? 26 : 20;
  const pinned = input.pin !== null;
  const isBehind = (m: JourneyInput["milestones"][number]) => m.behind ?? m.date < input.today;
  const byDate = [...input.milestones].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  // Steps still ahead in one semester end with the last one before the next ring, each earlier one before it. Where today is so late
  // that the pin would take their room, it moves back in its semester: a deadline never stands in the semester after its own.
  const ahead = byDate
    .filter((m) => !isBehind(m))
    .map((milestone) => ({ milestone, ...inSemester(distanceOf(stops, t, milestone.date)) }))
    .map(({ at, ...own }, i, all) => {
      const last = own.hi - SPACING * all.slice(i + 1).filter((other) => other.hi === own.hi).length;
      return { ...own, last, at: Math.min(at, Math.max(own.lo, last)) };
    });
  const now = inSemester(distanceOf(stops, t, input.today));
  const nextHere = ahead.find((m) => m.hi === now.hi);
  if (pinned && nextHere)
    pinAt = Math.min(pinAt, Math.max(now.lo - CLEAR + RING_CLEAR + 6, nextHere.last - apart - nameRoom));
  // Behind the pin a diamond may come closer to it and to its station's ring, its corner just off the ring (its name keeps off
  // the pin's head anyway): in a semester's first weeks the pin then moves on as little as it can.
  const behindApart = mode === "wave" ? 16 : 12;
  const behind = byDate.filter(isBehind).map((milestone) => {
    const raw = distanceOf(stops, t, milestone.date);
    const { lo, at } = inSemester(raw);
    const nearRing = lo - CLEAR + RING_CLEAR + 6;
    return {
      key: milestone.key,
      label: milestone.label,
      at: pinned ? Math.max(Math.min(lo, Math.max(nearRing, raw)), Math.min(at, pinAt - behindApart)) : at,
    };
  });
  let low = -Infinity;
  for (const p of behind) {
    p.at = Math.max(p.at, low);
    low = p.at + SPACING;
  }
  const lastBehind = behind[behind.length - 1];
  if (pinned && lastBehind && pinAt < lastBehind.at + behindApart) pinAt = offPinRing(lastBehind.at + behindApart);
  const placed = [...behind];
  /** Where an ahead diamond may move on to when its name finds no place: the end of its semester. */
  const roomOf = new Map<string, number>();
  for (const { milestone, hi, at: own } of ahead) {
    let at = own;
    if (pinned && at < pinAt + near) at = pinAt + apart;
    if (at > hi) for (const stop of t.stops) if (Math.abs(at - stop) < CLEAR) at = stop + CLEAR;
    if (at > t.length - CLEAR) at = t.length - 2 * CLEAR;
    while (placed.some((p) => Math.abs(p.at - at) < SPACING)) at += SPACING;
    placed.push({ key: milestone.key, label: milestone.label, at });
    roomOf.set(milestone.key, Math.max(at, hi));
  }
  const diamondSpots = placed.map((p) => ({ ...p, ...pointAt(t, p.at) }));
  taken.push(...diamondSpots.map((d) => square(d, 7)));

  const here = pointAt(t, pinAt);
  if (input.pin !== null)
    taken.push(
      mode === "wave"
        ? { left: here.x - 12, top: here.y - 31, width: 24, height: 36 }
        : { left: here.x - 9, top: here.y - 28, width: 18, height: 30 },
    );

  const course: Box[] = [];
  for (let d = 0; d <= t.length; d += 4) course.push(square(pointAt(t, d), 2));
  const scene: NameScene = {
    mode,
    track: t,
    width,
    height,
    scale,
    diamonds: diamondSpots,
    roomOf,
    texts: [...stations.map((s) => s.label), goal.label],
    course,
    head: pinned ? [{ left: here.x - 22, top: here.y - 30, width: 44, height: 32 }] : [],
    firstRow: Math.min(...stations.map((s) => s.y)),
  };
  /** "Du bist hier" beside the pin's head over the path, else under it, else beside the pin, else higher; nearest first, sliding away. */
  const pillOf = (occupied: Box[], text: string): { pill: Box; clear: boolean } => {
    const w = textWidth(text, scale) + 16;
    const h = Math.round(LINE * scale + 4);
    const lefts = [
      here.x + 10,
      here.x - 10 - w,
      ...[1, 2, 3, 4, 5, 6].flatMap((k) => [here.x + 10 + 12 * k, here.x - 10 - w - 12 * k]),
    ];
    // Right over the pin's head first, where it can only be the pin's (centred, else slid while it still spans the pin); last a
    // row higher, where the diamonds' names took the first.
    const overHead = [0, 1, -1, 2, -2, 3, -3]
      .map((k) => clampX(here.x - w / 2 + 12 * k, w))
      .filter((left) => left + 12 <= here.x && left + w - 12 >= here.x);
    const options: Box[] = [
      ...overHead.map((left) => ({ left, top: here.y - 28 - h, width: w, height: h })),
      ...[here.y - 20 - h, here.y + 4, here.y - h / 2, here.y - 33 - h].flatMap((top) =>
        lefts.map((left) => ({ left, top, width: w, height: h })),
      ),
    ];
    const found = options.find(freeOf(occupied));
    const pill = found ?? { left: clampX(here.x + 10, w), top: Math.max(0, here.y - 20 - h), width: w, height: h };
    occupied.push(pill);
    return { pill, clear: found !== undefined };
  };
  // The pill first, as it always was; where that leaves a diamond without its name (two diamonds and today in one month), the
  // names first, if the pill still finds a free place then.
  const arranged = (() => {
    if (input.pin === null) return { diamonds: nameAll(scene, taken, null), pin: null };
    const pillFirst = [...taken];
    const first = pillOf(pillFirst, input.pin);
    const named = nameAll(scene, pillFirst, first.pill);
    if (named.every((d) => d.label)) return { diamonds: named, pin: { ...here, at: pinAt, pill: first.pill } };
    const namesFirst = [...taken];
    const renamed = nameAll(scene, namesFirst, null);
    const second = renamed.every((d) => d.label) ? pillOf(namesFirst, input.pin) : null;
    return second?.clear
      ? { diamonds: renamed, pin: { ...here, at: pinAt, pill: second.pill } }
      : { diamonds: named, pin: { ...here, at: pinAt, pill: first.pill } };
  })();
  const { diamonds, pin } = arranged;
  const nameless = diamonds.filter((d) => !d.label).length;
  if (pinned && nextHere && nameless > 0 && nameRoom === 0) {
    const wider = journeyLayout(input, NAME_ROOM);
    if (wider.diamonds.filter((d) => !d.label).length < nameless) return wider;
  }

  const walked: Segment[] = [];
  let previous: Point | null = null;
  for (const p of t.points) {
    if (p.d > pinAt) break;
    if (previous) walked.push({ from: previous, to: { x: p.x, y: p.y } });
    previous = { x: p.x, y: p.y };
  }
  if (previous && pinAt > 0) walked.push({ from: previous, to: here });
  // A few days in, the walked piece would be a stub between the first ring and the pin.
  if (pinAt < 40 && !behind.length) walked.length = 0;
  const dots: (Point & { at: number })[] = [];
  for (let d = pinAt + DOT_STEP; d <= t.length; d += DOT_STEP) dots.push({ ...pointAt(t, d), at: d });

  // The room over the first row is kept for a label or the pin's pill there; without one the path begins right at its top.
  const tops = [
    ...stations.flatMap((s) => [s.y - STATION_RADIUS, s.label.top]),
    ...[goal.y - GOAL_RADIUS, goal.label.top],
    ...diamonds.flatMap((d) => [d.y - 7, d.label?.top ?? d.y]),
    ...(pin ? [pin.y - 28, pin.pill.top] : []),
  ];
  const dy = Math.max(0, Math.min(...tops) - 2);
  const up = <T extends Point>(p: T): T => ({ ...p, y: p.y - dy });
  const upBox = <T extends Box>(b: T): T => ({ ...b, top: b.top - dy });
  return {
    mode,
    width,
    height: height - dy,
    stations: stations.map((s) => ({ ...up(s), label: upBox(s.label) })),
    goal: { ...up(goal), label: upBox(goal.label) },
    walked: walked
      .filter((s) => s.from.x !== s.to.x || s.from.y !== s.to.y)
      .map((s) => ({ from: up(s.from), to: up(s.to) })),
    dots: dots.map(up),
    pin: pin ? { ...up(pin), pill: upBox(pin.pill) } : null,
    diamonds: diamonds.map((d) => ({ ...up(d), label: d.label ? upBox(d.label) : null })),
  };
}
