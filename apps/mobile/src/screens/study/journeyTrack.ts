/**
 * The Studienreise's path, as Obsidian drew it (verlauf.js `bahnSchmal`, `bahnBreit`): a phone gets a snake, one study year
 * per row with a turn at each end; a wide page a wave, the stations alternating up and down (too many for a wave: a snake with
 * more stations per row). Distances along it place everything else (`journeyGeometry`).
 */

export interface Point {
  x: number;
  y: number;
}

/** A station's ring with its selection ring, and the goal's. */
export const STATION_RADIUS = 21;
export const GOAL_RADIUS = 22;
/** Line height of the `small` text at the default size. */
export const LINE = 16;

type Piece = { steps: number; f: (u: number) => Point };

const straight = (a: Point, b: Point): Piece => ({
  steps: 1,
  f: (u) => ({ x: a.x + (b.x - a.x) * u, y: a.y + (b.y - a.y) * u }),
});

/** Half an ellipse from (x, top) down to (x, top + 2 ry), bulging right (1) or left (-1). */
const turn = (x: number, top: number, rx: number, ry: number, side: 1 | -1): Piece => ({
  steps: 24,
  f: (u) => {
    const a = -Math.PI / 2 + Math.PI * u;
    return { x: x + side * rx * Math.cos(a), y: top + ry + ry * Math.sin(a) };
  },
});

/** A wave's piece: leaves and arrives level. */
const swing = (a: Point, b: Point): Piece => {
  const dx = (b.x - a.x) / 2;
  return {
    steps: 24,
    f: (u) => {
      const v = 1 - u;
      const x = v * v * v * a.x + 3 * v * v * u * (a.x + dx) + 3 * v * u * u * (b.x - dx) + u * u * u * b.x;
      const y = v * v * v * a.y + 3 * v * v * u * a.y + 3 * v * u * u * b.y + u * u * u * b.y;
      return { x, y };
    },
  };
};

export interface Track {
  points: readonly (Point & { d: number })[];
  /** Distance of each station, the goal last. */
  stops: readonly number[];
  length: number;
}

function track(sections: readonly (readonly Piece[])[]): Track {
  const points: (Point & { d: number })[] = [];
  const stops = [0];
  let length = 0;
  for (const section of sections) {
    for (const piece of section) {
      for (let k = points.length ? 1 : 0; k <= piece.steps; k++) {
        const p = piece.f(k / piece.steps);
        const last = points[points.length - 1];
        if (last) length += Math.hypot(p.x - last.x, p.y - last.y);
        points.push({ ...p, d: length });
      }
    }
    stops.push(length);
  }
  return { points, stops, length };
}

export function pointAt(t: Track, d: number): Point {
  const s = Math.max(0, Math.min(t.length, d));
  let lo = 0;
  let hi = t.points.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if ((t.points[mid] as { d: number }).d <= s) lo = mid;
    else hi = mid;
  }
  const a = t.points[lo] as Point & { d: number };
  const b = t.points[hi] as Point & { d: number };
  const u = b.d > a.d ? (s - a.d) / (b.d - a.d) : 0;
  return { x: a.x + (b.x - a.x) * u, y: a.y + (b.y - a.y) * u };
}

export interface Shape {
  mode: "snake" | "wave";
  track: Track;
  height: number;
  /** Per stop (the goal last): label under the ring, else over it. */
  below: readonly boolean[];
}

/** Room for two lines of labels at this scale. */
export const labelHeight = (scale: number) => Math.round(2 * LINE * scale);

function snake(width: number, n: number, scale: number, labelWidth: number, perRow: number): Shape {
  const labels = labelHeight(scale);
  // Over each row room for a diamond's label and the pill of "Du bist hier", well apart from the stations' names of the row
  // above (a name between the rows read as theirs, review o2); over the first a little more.
  const above = Math.round(26 + 16 * scale);
  const top = Math.round(34 + 18 * scale) + 4;
  const gap = STATION_RADIUS + 4 + labels + 2 + above;
  const ry = gap / 2;
  const rx = Math.min(ry, 40);
  const inset = Math.max(Math.ceil(labelWidth / 2) + 2, rx + 6, GOAL_RADIUS + 2);
  const step = (width - 2 * inset) / perRow;
  const x = (j: number) => inset + j * step;
  const y = (row: number) => top + row * gap;
  const sections: Piece[][] = [];
  for (let i = 0; i < n; i++) {
    const row = Math.floor(i / perRow);
    const j = i % perRow;
    const forward = row % 2 === 0;
    const from = { x: forward ? x(j) : x(perRow - j), y: y(row) };
    const to = { x: forward ? x(j + 1) : x(perRow - j - 1), y: y(row) };
    const pieces = [straight(from, to)];
    if (j === perRow - 1 && i < n - 1) pieces.push(turn(to.x, y(row), rx, ry, forward ? 1 : -1));
    sections.push(pieces);
  }
  const rows = Math.ceil(n / perRow);
  return {
    mode: "snake",
    track: track(sections),
    height: y(rows - 1) + STATION_RADIUS + 4 + labels + 4,
    below: Array.from({ length: n + 1 }, () => true),
  };
}

function wave(width: number, n: number, scale: number, labelWidth: number): Shape {
  const labels = labelHeight(scale);
  const up = 6 + labels + 4 + STATION_RADIUS;
  // The swing grows with the page, so a wide wave doesn't run flat.
  const down = up + Math.round(Math.max(50, Math.min(80, width * 0.06)));
  const inset = Math.max(Math.ceil(labelWidth / 2) + 2, GOAL_RADIUS + 2);
  const step = (width - 2 * inset) / n;
  const at = (i: number) => ({ x: inset + i * step, y: i % 2 ? down : up });
  const sections = Array.from({ length: n }, (_, i) => [swing(at(i), at(i + 1))]);
  return {
    mode: "wave",
    track: track(sections),
    height: down + STATION_RADIUS + 4 + labels + 6,
    below: Array.from({ length: n + 1 }, (_, i) => i % 2 === 1),
  };
}

/**
 * Wave where it fits: a wide page, and each label has two steps (they alternate up and down). Else a snake: on a phone one
 * study year per row, wider an even number of stations per row, so winter semesters stay in the same columns.
 */
export function shape(width: number, n: number, scale: number, labelWidth: number): Shape {
  const inset = Math.max(Math.ceil(labelWidth / 2) + 2, GOAL_RADIUS + 2);
  const waveStep = (width - 2 * inset) / n;
  if (width >= 520 && waveStep >= Math.max(76 * scale, (labelWidth + 12) / 2)) return wave(width, n, scale, labelWidth);
  const slot = Math.max(110 * scale, labelWidth + 16);
  // A phone: two stations to a row (a study year), three where their names fit side by side and it saves a row (Philip's first
  // screen should reach the modules); from 84 pt a station, so the diamonds between them keep room for their names.
  const snakeInset = Math.max(Math.ceil(labelWidth / 2) + 2, 46, GOAL_RADIUS + 2);
  const three =
    n > 4 &&
    Math.ceil(n / 3) < Math.ceil(n / 2) &&
    (width - 2 * snakeInset) / 3 >= Math.max(labelWidth + 4, 84 * scale);
  const perRow = width < 520 ? (three ? 3 : 2) : Math.max(2, 2 * Math.floor((width - 2 * inset) / (2 * slot)));
  return snake(width, n, scale, labelWidth, Math.min(perRow, Math.max(2, n)));
}
