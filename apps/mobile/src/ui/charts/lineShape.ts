/** A line through points, as thin bars laid from point to point: without SVG it needs no native module. */
export interface LinePiece {
  left: number;
  top: number;
  width: number;
  /** Degrees, turned about the piece's middle. */
  angle: number;
}

export interface Spot {
  x: number;
  y: number;
}

/**
 * Where each value stands in a chart `width` × `height`: evenly apart, each in the middle of its touch cell (`useScrub`). The axis
 * runs from the least to the largest value, not from 0, since a line shows change; equal values lie halfway up.
 */
export function lineSpots(values: readonly number[], width: number, height: number): Spot[] {
  const least = Math.min(...values);
  const span = Math.max(...values) - least;
  return values.map((value, i) => ({
    x: ((i + 0.5) / values.length) * width,
    y: span === 0 ? height / 2 : height - ((value - least) / span) * height,
  }));
}

export function linePieces(spots: readonly Spot[], thickness: number): LinePiece[] {
  return spots.slice(1).map((to, i) => {
    const from = spots[i]!;
    const width = Math.hypot(to.x - from.x, to.y - from.y);
    return {
      left: (from.x + to.x) / 2 - width / 2,
      top: (from.y + to.y) / 2 - thickness / 2,
      width,
      angle: (Math.atan2(to.y - from.y, to.x - from.x) * 180) / Math.PI,
    };
  });
}
