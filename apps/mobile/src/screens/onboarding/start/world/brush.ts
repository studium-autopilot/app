/** Tübingen on the horizon is Heute's picture of it, said to a brush instead of as SVG, because the road is one canvas. */
export interface Brush {
  fill: (path: string, colour: string, opacity?: number) => void;
  line: (path: string, colour: string, width: number, opacity?: number) => void;
}

export interface TownFrame {
  /** With what lies past the screen's edges, `over` on each side. */
  width: number;
  over: number;
  /** Where the town stands. */
  base: number;
  /** One unit: 1 pt on a phone. */
  s: number;
}
