/**
 * Tübingen on the horizon: the Neckarfront as Heute's river card draws it (its `Town`, `Landmarks` and `PlaneTree`), said to a
 * brush instead of as SVG, because the road is one canvas. The road leads to the place the card shows.
 */
export interface Brush {
  fill: (path: string, colour: string, opacity?: number) => void;
  line: (path: string, colour: string, width: number, opacity?: number) => void;
}

export interface TownFrame {
  width: number;
  /** Where the town stands. */
  base: number;
  /** One unit: 1 pt on a phone. */
  s: number;
}
