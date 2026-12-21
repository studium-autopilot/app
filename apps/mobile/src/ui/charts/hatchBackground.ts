/**
 * Diagonal stripes as a view's own background: a tile of `step` points with a 1 pt line across it, repeated. One view, where a
 * view per stripe built a month's hatched weeks from about 1,100 views on an iPad, again on every step to the next month and
 * after a layout pass (review 22.11.). The same CSS on iOS (`backgroundImage`, `backgroundSize`, `backgroundRepeat`) and on web.
 */
export interface HatchBackground {
  backgroundImage: string;
  backgroundSize: string;
  backgroundRepeat: "repeat";
}

const percent = (value: number) => `${Math.round(value * 100) / 100}%`;

export function hatchBackground(colour: string, step: number): HatchBackground {
  // At 135° the gradient runs along the tile's diagonal, step·√2 long, and its lines rise to the right ("/"). Two lines on the
  // diagonal, at its start and its middle, meet the next tile's, so the stripes run on unbroken `step` points apart; a line 1 pt
  // wide is 1 / (step·√2) of the diagonal.
  const line = 100 / (step * Math.SQRT2);
  const stops = [
    `${colour} 0%`,
    `${colour} ${percent(line)}`,
    `transparent ${percent(line)}`,
    "transparent 50%",
    `${colour} 50%`,
    `${colour} ${percent(50 + line)}`,
    `transparent ${percent(50 + line)}`,
    "transparent 100%",
  ];
  return {
    backgroundImage: `linear-gradient(135deg, ${stops.join(", ")})`,
    backgroundSize: `${step}px ${step}px`,
    backgroundRepeat: "repeat",
  };
}
