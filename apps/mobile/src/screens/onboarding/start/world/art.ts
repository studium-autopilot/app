import type { SkPaint, SkPicture } from "@shopify/react-native-skia";
import type { Road, RoadKind, RoadWeek } from "./roadModel";
import type { Shape } from "./sides";
import type { KeyShape } from "./slabs";

/** A flat shape and its colour. */
export interface Plate {
  shape: Shape;
  paint: SkPaint;
}

/** A tile's top by day, or as it shines at night on the road. */
export interface Skin {
  /** From the lowest to the highest. */
  plates: readonly Plate[];
  /** So far off that its edge can't be told from it: one shape a box. */
  plain: readonly Plate[];
  /** What is written on it; null without words. */
  words: SkPicture | null;
  /** The words of a week that lies too far off to be read until a push brings it near. */
  near: SkPicture | null;
}

/** One side of a tile. */
export interface Face {
  sides: readonly Plate[];
  day: Skin;
  /** Null by day. */
  night: Skin | null;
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

export interface Slabs {
  shadow: SkPicture;
  keys: readonly KeyShape[];
  /** The bare calendar's numbers. */
  dates: SkPicture | null;
}

export interface WeekArt {
  index: number;
  kind: RoadKind;
  days: readonly { x: number; today: boolean; number: string; name: string }[];
  word: string | null;
  /** The days' keys at rest: of the bare calendar, and of the weeks as deep as their hours. */
  slabs: Readonly<Record<"closed" | "open", Slabs>>;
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
