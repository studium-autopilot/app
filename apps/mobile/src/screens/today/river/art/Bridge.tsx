import { Circle, Path } from "react-native-svg";
import { deckOf, type Frame } from "../frame";
import type { Light } from "../../scene/light";
import { box, dot, n, steady } from "../../scene/pen";
import { RIVER } from "../../../../ui/tokens";

export interface Span {
  from: number;
  to: number;
}

/** The Neckarbrücke over an exam period: an arch a week or so, its lamps, and from May to September its flower boxes. */
export function Bridge({
  frame,
  light,
  span,
  reached,
  month,
}: {
  frame: Frame;
  light: Light;
  span: Span;
  reached: boolean;
  month: number;
}) {
  const { s, water } = frame;
  const colour = (value: string) => light.paint(value, reached ? 0 : 0.26);
  const count = Math.max(1, Math.round((span.to - span.from) / (17 * s)));
  const arch = (span.to - span.from) / count;
  const top = deckOf(frame);
  const foot = water + 11 * s;
  const arches = Array.from({ length: count }, (_, i) => {
    const left = span.from + arch * i + 1.8 * s;
    const right = left + arch - 3.6 * s;
    const r = (right - left) / 2;
    // Flatter than a half circle: a wide arch keeps its crown under the deck.
    const rise = Math.min(r, 9 * s);
    return { left, right, r, rise, crown: top + 6.4 * s };
  });
  const hole = arches
    .map(
      (a) =>
        `M${n(a.left)} ${n(foot)}V${n(a.crown + a.rise)}A${n(a.r)} ${n(a.rise)} 0 0 1 ${n(a.right)} ${n(a.crown + a.rise)}V${n(foot)}Z`,
    )
    .join("");
  const rim = arches
    .map(
      (a) => `M${n(a.left)} ${n(a.crown + a.rise)}A${n(a.r)} ${n(a.rise)} 0 0 1 ${n(a.right)} ${n(a.crown + a.rise)}`,
    )
    .join("");
  const lamps = Array.from({ length: count + 1 }, (_, i) => span.from + arch * i);
  const length = span.to - span.from;
  const boxes = Array.from({ length: Math.floor(length / (5 * s)) }, (_, i) => span.from + (i + 0.5) * 5 * s);
  return (
    <>
      <Path
        d={`${box(span.from - 3 * s, top, length + 6 * s, foot - top)}${hole}`}
        fill={colour(RIVER.stone)}
        fillRule="evenodd"
      />
      <Path
        d={Array.from(
          { length: Math.floor(length / (3.4 * s)) },
          (_, i) =>
            `M${n(span.from + i * 3.4 * s + steady(i, 71) * s)} ${n(top + (3.6 + (i % 2) * 1.5) * s)}h${n(2 * s)}`,
        ).join("")}
        stroke={colour(RIVER.stoneDark)}
        strokeWidth={n(0.5 * s)}
        opacity={0.6}
      />
      <Path d={rim} stroke={colour(RIVER.stoneDark)} strokeWidth={n(0.9 * s)} fill="none" opacity={0.75} />
      <Path d={box(span.from - 4 * s, top, length + 8 * s, 2.4 * s)} fill={colour(RIVER.stoneLight)} />
      <Path
        d={lamps
          .map((x) => `M${n(x)} ${n(foot)}l${n(-2.4 * s)} 0l${n(2.4 * s)} ${n(-4 * s)}l${n(2.4 * s)} ${n(4 * s)}Z`)
          .join("")}
        fill={colour(RIVER.stoneDark)}
        opacity={0.55}
      />
      {month >= 5 && month <= 9
        ? RIVER.flowers.map((flower, k) => (
            <Path
              key={flower}
              d={boxes
                .filter((_, i) => i % 3 === k)
                .map((x) => `${dot(x, top + 0.6 * s, 1.1 * s)}${dot(x + 1.7 * s, top + 1.3 * s, 0.9 * s)}`)
                .join("")}
              fill={colour(flower)}
            />
          ))
        : null}
      <Path
        d={lamps.map((x) => `M${n(x)} ${n(top)}v${n(-9 * s)}`).join("")}
        stroke={colour(RIVER.iron)}
        strokeWidth={n(0.9 * s)}
      />
      {lamps.map((x) => (
        <Circle
          key={x}
          cx={n(x)}
          cy={n(top - 10 * s)}
          r={n(5.4 * s)}
          fill={RIVER.glow}
          opacity={light.dark ? 0.2 : 0}
        />
      ))}
      <Path
        d={lamps.map((x) => dot(x, top - 10 * s, 1.8 * s)).join("")}
        fill={light.dark ? RIVER.glow : colour(RIVER.lamp)}
      />
    </>
  );
}
