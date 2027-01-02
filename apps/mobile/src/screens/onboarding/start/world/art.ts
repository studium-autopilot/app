import type { SkPaint, SkPicture } from "@shopify/react-native-skia";
import type { Road, RoadBox, RoadKind, RoadWeek } from "./roadModel";
import type { Outline } from "./sides";
import type { SlabPart } from "./slabs";

/** One side of a tile. */
export interface Face {
  side: SkPicture;
  /** The same as outlines, for as long as it stands whole before the camera (`drawSide`). */
  solid: readonly { outline: Outline; paint: SkPaint }[];
  top: SkPicture;
  /** The top as it shines at night on the road; null by day. */
  lit: SkPicture | null;
  /** Both with their words, for a week that lies too far off to be read until a push brings it near. */
  near: { top: SkPicture; lit: SkPicture | null } | null;
  /** Its middle on the week's page, which it turns about. */
  x: number;
  y: number;
  /** From there to its near edge. */
  half: number;
}

/** Boxes that move together: one by one in the weeks before the student's feet, a week at a time further off. */
export interface Block {
  /** What it shows first, and what once it has turned over; null when it only turns away. */
  first: Face;
  second: Face | null;
  /** Its column, for what runs over the week from left to right. */
  x: number;
  /** The second at which it comes down on its place; `STANDS` when it lies there from the first moment on. */
  comes: number;
  /** The second at which it turns; `NEVER` when it stays as it is. */
  turns: number;
}

/** What happens to a tile between two roads at the same place. */
export type Change = "come" | "turn" | "go" | "news";
/** When it happens, in seconds after the new road is there. */
export type When = (box: RoadBox, week: number, change: Change) => number;

export interface WeekArt {
  index: number;
  kind: RoadKind;
  days: readonly { x: number; today: boolean; number: string; name: string }[];
  word: string | null;
  /** The days' tiles as recordings: of the bare calendar, and of the weeks as deep as their hours. */
  slabs: Readonly<Record<"closed" | "open", Readonly<Record<SlabPart, SkPicture>>>>;
  blocks: readonly Block[];
  flags: RoadWeek["flags"];
}

export interface RoadArt {
  /** What it was made of, for the road that comes after it. */
  road: Road;
  /** What stands on it, to tell two roads apart. */
  key: string;
  weeks: readonly WeekArt[];
  depth: number;
  boxed: boolean;
  /** Its columns are days; lanes of modules are not. */
  dated: boolean;
  /** From this many points a day on, what stands on its tiles can be read. */
  readable: number;
}
