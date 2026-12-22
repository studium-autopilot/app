/**
 * The season card's lanes, in time order, so the card reads left to right and top to bottom as the season runs (review 05.12.:
 * "Demnächst" stood above a February period although its date lay in March). Each exam period is a lane with the registration
 * windows that lead to it, its band and its exam days, named as its card below ("Haupttermin", "Nachholtermin") with what that
 * card lists. What lies outside the periods has no name of its own (the list right under the card is "Demnächst"): each such
 * date, and each window of no period, is a nameless lane of its own, so it never stands on a registration bar, its hairline or
 * next to a band and reads as part of them (review 06.12.: B290 on the Haupttermin's bar, an exam a day after the period on the
 * band's edge). `packLanes` then puts lanes side by side on one line where names and marks leave room, so an iPad holds the
 * season in one line and a phone steps down only where a name or a mark would meet the next lane's.
 */
import type { IsoDate } from "@studium-autopilot/core";
import type { ExamSeason, SeasonMark, SeasonPeriod, SeasonWindow } from "./examSeason";
import { count, partRuns } from "../text/format";

export interface LaneSizes {
  /** An exam period's band; the height of a lane's marks. */
  band: number;
  /** A registration window's bar. */
  bar: number;
  /** A day's dot, its ring where it is one, and the halo of the card's colour round it. */
  dot: number;
  ring: number;
  halo: number;
  /** How far a band's edge lies outside its first and last day, so a dot on those days stays clear of it (at least: `bandOut`). */
  out: number;
}

/** An iPad's full-width chart draws its marks larger, so the season reads from across the page. */
export const SEASON_SIZES: Readonly<Record<"phone" | "tablet", LaneSizes & { line: number }>> = {
  phone: { band: 12, bar: 6, dot: 6, ring: 1.5, halo: 1, out: 2, line: 6 },
  tablet: { band: 18, bar: 8, dot: 10, ring: 2, halo: 1.5, out: 3, line: 10 },
};

/**
 * The clear space names on one line keep, and the wider one marks keep, so a date outside the periods never stands next to a band
 * or bar and reads as part of it.
 */
export const LANE_GAPS = { marks: 8, name: 3 } as const;

export interface LaneWindow {
  window: SeasonWindow;
  /** It opened before the card's first day: drawn open at its start, as a bar that runs on past the week's edge. */
  openStart: boolean;
  estimated: boolean;
}

export interface LaneMark extends SeasonMark {
  /** The exam is today: drawn over today's line. */
  today: boolean;
}

export interface SeasonLane {
  key: string;
  /** null: a nameless lane of what lies outside the periods. */
  period: SeasonPeriod | null;
  /** The period began before the card's first day: its band is drawn open at its start. */
  openStart: boolean;
  /** Closed ones first, so an open window lies on top where two overlap. */
  windows: readonly LaneWindow[];
  /** By day. */
  marks: readonly LaneMark[];
  /** Its marks' extent, as shares of the card's width. */
  from: number;
  to: number;
  /** The hairline that ties its first window to its band; null without either. */
  tie: { from: number; to: number } | null;
  /** What its card lists: the student's exams and interim tests in the period, also those before the card's first day. */
  exams: number;
  interims: number;
}

const RANK: Readonly<Record<SeasonWindow["registration"]["phase"], number>> = { closed: 0, upcoming: 1, open: 2 };

/** A window's lane: the period it is the registration of, else the first period after it closes, else none. */
function periodOfWindow(window: SeasonWindow, periods: readonly SeasonPeriod[]): SeasonPeriod | null {
  const id = window.registration.event.id;
  const own = periods.find(
    (p) =>
      p.registration &&
      (p.registration.event.id === id ||
        (p.registration.from === window.registration.from && p.registration.until === window.registration.until)),
  );
  return own ?? periods.find((p) => p.from >= window.to) ?? null;
}

export function seasonLanes(
  season: Pick<ExamSeason, "from" | "to" | "periods" | "windows" | "marks">,
  today: IsoDate,
): SeasonLane[] {
  const periodOf = (mark: SeasonMark) =>
    season.periods.find((p) => p.period.start <= mark.exam.date && mark.exam.date <= p.period.end) ?? null;
  const laneMark = (mark: SeasonMark): LaneMark => ({ ...mark, today: mark.exam.date === today });
  const byPlace = (a: { at: number }, b: { at: number }) => a.at - b.at;
  // A window that closed before the card's first day has nothing left to draw.
  const windows = season.windows
    .filter((w) => w.to > 0)
    .sort((a, b) => RANK[a.registration.phase] - RANK[b.registration.phase])
    .map((window): LaneWindow => {
      const { from, until, event } = window.registration;
      return { window, openStart: (from ?? until ?? event.start) < season.from, estimated: event.estimated === true };
    });
  const windowsOf = (period: SeasonPeriod | null) =>
    windows.filter((w) => periodOfWindow(w.window, season.periods) === period);

  const lanes: SeasonLane[] = season.periods.map((period) => {
    const own = windowsOf(period);
    const first = own.length ? Math.min(...own.map((w) => w.window.from)) : null;
    return {
      key: `${period.period.semester}-${period.period.sitting}-${period.period.start}`,
      period,
      openStart: period.period.start < season.from,
      windows: own,
      marks: season.marks
        .filter((m) => periodOf(m) === period)
        .map(laneMark)
        .sort(byPlace),
      from: Math.min(period.from, first ?? period.from),
      to: Math.max(period.to, ...own.map((w) => w.window.to)),
      tie: first !== null && first < period.from ? { from: first, to: period.from } : null,
      exams: period.exams.filter((e) => !e.interimTest).length,
      interims: period.exams.filter((e) => e.interimTest).length,
    };
  });

  // Outside the periods: each date and each window of no period a nameless lane of its own.
  const nameless = (key: string, marks: LaneMark[], own: LaneWindow[]): SeasonLane => ({
    key,
    period: null,
    openStart: false,
    windows: own,
    marks,
    from: Math.min(...marks.map((m) => m.at), ...own.map((w) => w.window.from)),
    to: Math.max(...marks.map((m) => m.at), ...own.map((w) => w.window.to)),
    tie: null,
    exams: 0,
    interims: 0,
  });
  const loose = [
    ...season.marks.filter((m) => !periodOf(m)).map((m) => nameless(`outside-${m.exam.event.id}`, [laneMark(m)], [])),
    ...windowsOf(null).map((w) => nameless(`window-${w.window.registration.event.id}`, [], [w])),
  ];
  return [...lanes, ...loose].sort((a, b) => a.from - b.from || a.to - b.to);
}

/** "Haupttermin · 5 Prüfungen", "Nachholtermin", "Haupttermin · SS 2027"; null for a nameless lane. */
export function laneName(lane: SeasonLane, showSemester: boolean): { name: string; rest: string | null } | null {
  const { period } = lane;
  if (!period) return null;
  const name = period.period.sitting === "resit" ? "Nachholtermin" : "Haupttermin";
  const [, semester, exams, interims] = partRuns([
    name,
    showSemester ? period.period.semester : null,
    lane.exams > 0 && count(lane.exams, "Prüfung", "Prüfungen"),
    lane.interims > 0 && count(lane.interims, "Zwischentest", "Zwischentests"),
  ]);
  return { name, rest: [semester, exams, interims].filter(Boolean).join("") || null };
}

/** Where a lane's name starts: over its band (or its first mark), moved left as far as it must to end inside the card. */
export function nameLeft(lane: SeasonLane, nameWidth: number, width: number): number {
  return Math.max(0, Math.min((lane.period?.from ?? lane.from) * width, width - nameWidth));
}

/** A lane's place on a line, in points: its marks and, when it has one, its name. */
export interface LaneBox {
  marks: readonly [number, number];
  name: readonly [number, number] | null;
}

/**
 * Each lane's box at `width` points: its marks reach `reach` past its first and last day; its name (`names[i]`, its laid-out
 * width with `halo` either side, null without a name) stands where `nameLeft` puts it.
 */
export function laneBoxes(
  lanes: readonly SeasonLane[],
  width: number,
  reach: number,
  names: readonly (number | null)[],
  halo: number,
): LaneBox[] {
  return lanes.map((lane, i) => {
    const box = names[i];
    const left = box === null || box === undefined ? 0 : nameLeft(lane, box - 2 * halo, width) - halo;
    return {
      marks: [lane.from * width - reach, lane.to * width + reach],
      name: box === null || box === undefined ? null : [left, left + box],
    };
  });
}

/**
 * Lines for lanes in time order. A named lane (a period's) joins the line the named lane before it is on when its marks start
 * `gaps.marks` after that line's marks and its name `gaps.name` after the line's names; else it starts a new line below, never
 * backing up, so the periods read in time order as a staircase. Then each nameless lane (a date or window outside the periods)
 * takes the first line where its marks keep `gaps.marks` from every mark and name on it, else a new line at the bottom: a date
 * never stands next to a band or bar, nor under another lane's name, which would claim it.
 */
export function packLanes(boxes: readonly LaneBox[], gaps: { marks: number; name: number }): number[] {
  const lines: { marks: number; name: number; taken: (readonly [number, number])[] }[] = [];
  const result = boxes.map((box) => {
    if (!box.name) return -1;
    const line = lines[lines.length - 1];
    if (line && box.marks[0] >= line.marks + gaps.marks && box.name[0] >= line.name + gaps.name) {
      line.marks = box.marks[1];
      line.name = box.name[1];
      line.taken.push(box.marks, box.name);
    } else {
      lines.push({ marks: box.marks[1], name: box.name[1], taken: [box.marks, box.name] });
    }
    return lines.length - 1;
  });
  const clear = (taken: readonly (readonly [number, number])[], [a, b]: readonly [number, number]) =>
    taken.every(([c, d]) => a >= d + gaps.marks || b <= c - gaps.marks);
  boxes.forEach((box, i) => {
    if (box.name) return;
    let index = lines.findIndex((line) => clear(line.taken, box.marks));
    if (index < 0) index = lines.push({ marks: box.marks[1], name: -Infinity, taken: [] }) - 1;
    lines[index]!.taken.push(box.marks);
    result[i] = index;
  });
  return result;
}

/**
 * The marks a lane draws at `width` points: all of them, or, on a band where two days' marks would meet (closer than `space`,
 * a mark with its halo), none: the band alone, its name counting them (review 06.12.: four dots overlapped into a coin stack at
 * 320 pt). Never some of them, so a lane's marks always match its name's count. Marks of one day stand on one place and count
 * as one.
 */
export function drawnMarks(lane: SeasonLane, width: number, space: number): readonly LaneMark[] {
  const places = [...new Set(lane.marks.map((m) => m.at))].sort((a, b) => a - b);
  const meet = places.some((at, i) => i > 0 && (at - places[i - 1]!) * width < space);
  return lane.period && meet ? [] : lane.marks;
}

/** What a line draws, bottom to top: each lane's ground, today's line, then every lane's marks, so a mark of today stands on the line. */
export type LineLayer = { kind: "ground"; lane: SeasonLane } | { kind: "today" } | { kind: "marks"; lane: SeasonLane };

export function lineLayers(line: readonly SeasonLane[]): LineLayer[] {
  return [
    ...line.map((lane) => ({ kind: "ground" as const, lane })),
    { kind: "today" as const },
    ...line.map((lane) => ({ kind: "marks" as const, lane })),
  ];
}

/**
 * How far a band's edge stands outside its first and last day, for days `day` points wide: at least `sizes.out`, and far enough
 * that a mark on its first or last day (`sizes.dot` on a `sizes.halo`) stays inside it, which also keeps today's line on that day
 * clear of the edge (review 06.12.: a red ")" stuck out past the line on the period's last day).
 */
export function bandOut(sizes: { out: number; dot: number; halo: number }, day: number): number {
  return Math.max(sizes.out, sizes.dot / 2 + sizes.halo + 1 - day / 2);
}
