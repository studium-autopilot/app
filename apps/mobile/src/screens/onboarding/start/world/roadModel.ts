import type { IsoDate } from "@studium-autopilot/core";
import type { FlagKind } from "./scenery";

/** A tile that lies there from the first moment on, and one that never turns (`Block`), as moments on the road's clock. */
export const STANDS = -9;
export const NEVER = 99;

/** A day's tile: its column, its date, and today. */
export interface RoadDay {
  column: number;
  number: string;
  name: string;
  today: boolean;
}

export interface RoadLine {
  text: string;
  /** Its beginning and its baseline from the box's left and top edge, in points of Heute's week. */
  x: number;
  y: number;
  /** The room it has: a longer line shrinks into it as Heute's does. */
  room: number;
  size: number;
  bold: boolean;
  tone: "lead" | "room" | "change" | "muted" | "text";
  /** A cancelled session's name. */
  struck?: boolean;
  /** It ends in the sign for what no official source confirms. */
  marked?: boolean;
}

/** A session (or several in one box) on its place in the week, in points of Heute's grid. */
export interface RoadBox {
  x: number;
  y: number;
  width: number;
  height: number;
  look: "lecture" | "outlined" | "change" | "quiet" | "later" | "maybe" | "many" | "due" | "exam" | "empty";
  /** The course it belongs to: the same one again keeps its tile. */
  of: string;
  /** Something in it is off or elsewhere this time. */
  changed?: boolean;
  /** What a session looks like as planned, where this time it is off or elsewhere. */
  planned?: RoadBox;
  /** The module's colour, 1–6. */
  colour: number;
  lines: readonly RoadLine[];
  /** The colour bars of a shared box. */
  bars: readonly { x: number; y: number; height: number; colour: number }[];
}

export type RoadKind = "lecture" | "break" | "exam" | "free";

export interface RoadWeek {
  monday: IsoDate;
  /** Weeks from the one on the ground before us: 0 is this week. */
  index: number;
  kind: RoadKind;
  days: readonly RoadDay[];
  boxes: readonly RoadBox[];
  /** What the bare ground says at the beginning of a time without lectures. */
  word: string | null;
  flags: readonly RoadFlag[];
}

/** A deadline or an exam, standing on its day as it does on Heute's river. */
export interface RoadFlag {
  kind: FlagKind;
  column: number;
  /** How far up its day it stands, 0 at the near edge, 1 at the far one. */
  up: number;
}

export interface Road {
  key: string;
  weeks: readonly RoadWeek[];
  /** How many of them are this semester's, from the first on. */
  semester: number;
  /** A week of boxes is this deep, in units of a day's column: Heute's own proportion. */
  depth: number;
  hours: number;
  /** Sessions or lanes stand on it; else it is the bare calendar. */
  boxed: boolean;
  dated: boolean;
}

/** The road before anything on it has turned over: what is off or elsewhere lies there as it was planned. */
export function unturned(road: Road): Road {
  const weeks = road.weeks.map((week) => ({ ...week, boxes: week.boxes.map((box) => box.planned ?? box) }));
  return { ...road, weeks };
}
