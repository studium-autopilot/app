import { memo } from "react";
import { Path } from "react-native-svg";
import { mix, RIVER, TREE_YEAR, type TreePaint } from "../../../../ui/tokens";
import type { Light } from "../../scene/light";
import { cloudPath, dot, n, steady } from "../../scene/pen";
import type { RiverWeek } from "../riverModel";

export interface PlaneTreeProps {
  week: RiverWeek;
  i: number;
  x: number;
  base: number;
  s: number;
  pitch: number;
  light: Light;
  /** The boat has come this far: the tree stands in its colours, not in the haze. */
  reached: boolean;
}

/** How far into the haze a week still to come stands. */
const AHEAD = 0.5;
const TWIGS: readonly (readonly [from: number, dx: number, dy: number])[] = [
  [1.2, -0.84, -0.85],
  [1.05, 0.86, -0.9],
  [0.7, -0.66, -1.05],
  [0.55, 0.62, -1.1],
  [0.15, -0.34, -1.05],
  [0.05, 0.32, -1.1],
];
/** Where along a bough its side twig leaves it, and how far it reaches. */
const FORK = { at: 0.6, dx: 0.02, dy: -0.42 };

/**
 * One week of the semester as a plane tree of the Platanenallee: in the colours of its month, tall while lectures run and young
 * in the lecture-free weeks. A plane tree without its leaves keeps its seed balls; in a break lights hang between the twigs.
 */
export const PlaneTree = memo(function PlaneTree({ week, i, x, base, s, pitch, light, reached }: PlaneTreeProps) {
  const paint = TREE_YEAR[week.month - 1] as TreePaint;
  const young = week.kind === "free";
  const height = (39 + steady(i, 8) * 6) * s * (young ? 0.6 : 1);
  const r = Math.min(pitch * 0.62, 13.5 * s) * (young ? 0.86 : 1);
  const colour = (value: string) => light.paint(value, reached ? 0 : AHEAD);
  const top = base - height;
  const cy = top + r * 1.28;
  const trunk = colour(reached ? RIVER.nearBark : RIVER.bark);
  const twig = ([from, dx, dy]: (typeof TWIGS)[number], lift = 0) =>
    `M${n(x)} ${n(cy + from * r - lift)}Q${n(x + dx * r * 0.7)} ${n(cy + (from + dy * 0.4) * r - lift)} ${n(x + dx * r)} ${n(cy + (from + dy) * r - lift)}`;
  const fork = ([from, dx, dy]: (typeof TWIGS)[number], lift = 0) =>
    `M${n(x + dx * r * FORK.at)} ${n(cy + (from + dy * FORK.at * 0.62) * r - lift)}l${n((dx * 0.12 + FORK.dx) * r)} ${n(FORK.dy * r)}`;
  const twigs = TWIGS.map((entry) => twig(entry)).join("");
  const boughs = `${twigs}${TWIGS.slice(0, 4)
    .map((entry) => fork(entry))
    .join("")}`;
  const leafy = paint.leaf > 0.3;
  return (
    <>
      <Path
        d={`M${n(x - 1.5 * s)} ${base}L${n(x - 0.6 * s)} ${n(cy + r * 0.2)}h${n(1.2 * s)}L${n(x + 1.5 * s)} ${base}Z`}
        fill={trunk}
      />
      {/* The pale patches a plane tree's bark peels to. */}
      <Path
        d={`M${n(x - 0.4 * s)} ${n(base - 4 * s)}v${n(-2.6 * s)}M${n(x + 0.4 * s)} ${n(base - 8.4 * s)}v${n(-2 * s)}`}
        stroke={colour(RIVER.barkLight)}
        strokeWidth={n(0.8 * s)}
        strokeLinecap="round"
        opacity={0.75}
      />
      {leafy ? (
        <>
          <Path
            d={cloudPath(x, cy + r * 0.34, r * 0.96, r * 0.98, 9, i)}
            fill={colour(mix(light.shade, paint.dark, 0.2))}
          />
          <Path d={cloudPath(x, cy, r * 0.98, r * 1.16, 10, i + 40)} fill={colour(paint.dark)} />
          <Path
            d={cloudPath(x - r * 0.18, cy - r * 0.24, r * 0.68, r * 0.8, 8, i + 80)}
            fill={colour(mix(paint.lit, paint.dark, 0.45))}
          />
          <Path
            d={cloudPath(x - r * 0.28, cy - r * 0.48, r * 0.38, r * 0.42, 7, i + 120)}
            fill={colour(mix(paint.lit, paint.dark, 0.9))}
          />
          <Path
            d={Array.from({ length: 5 }, (_, k) =>
              dot(x + (steady(i * 7 + k, 61) - 0.35) * r * 1.3, cy + (steady(i * 7 + k, 62) - 0.2) * r * 1.2, 0.75 * s),
            ).join("")}
            fill={colour(paint.lit)}
            opacity={0.8}
          />
          {paint.leaf < 0.8 ? (
            <Path d={twigs} stroke={trunk} strokeWidth={n(0.8 * s)} fill="none" strokeLinecap="round" opacity={0.7} />
          ) : null}
        </>
      ) : (
        <>
          <Path
            d={cloudPath(x, cy, r * 0.9, r * 1.24, 9, i)}
            fill={colour(paint.dark)}
            opacity={paint.leaf > 0 ? 0.42 : 0.18}
          />
          <Path
            d={`${boughs}M${n(x)} ${n(cy + r)}V${n(cy - r * 1.12)}`}
            stroke={trunk}
            strokeWidth={n(0.8 * s)}
            fill="none"
            strokeLinecap="round"
          />
          <Path
            d={TWIGS.slice(0, 3)
              .map(([from, dx, dy]) => dot(x + dx * r * 0.86, cy + (from + dy * 0.72) * r + 1.6 * s, 0.85 * s))
              .join("")}
            fill={trunk}
          />
          {paint.snow > 0 ? (
            <>
              <Path
                d={TWIGS.map((entry) => twig(entry, 0.6 * s)).join("")}
                stroke={colour(RIVER.snow)}
                strokeWidth={n(0.62 * s)}
                fill="none"
                strokeLinecap="round"
                opacity={n(0.9 * paint.snow)}
              />
              <Path
                d={TWIGS.map(([from, dx, dy], k) =>
                  cloudPath(x + dx * r, cy + (from + dy) * r, (0.17 + (k % 3) * 0.03) * r, 0.11 * r, 5, i + k),
                ).join("")}
                fill={colour(RIVER.snow)}
                opacity={paint.snow}
              />
            </>
          ) : null}
        </>
      )}
      {paint.leaf > 0 && paint.leaf < 0.3 ? (
        <Path
          d={TWIGS.flatMap(([from, dx, dy]) =>
            [0.55, 1].map((k) => dot(x + dx * r * k, cy + (from + dy * k) * r, 1.15 * s)),
          ).join("")}
          fill={colour(paint.lit)}
        />
      ) : null}
      {/* Autumn leaves on the quay under the trees that lose them. */}
      {week.month >= 10 && week.month <= 11 ? (
        <Path
          d={Array.from({ length: 4 }, (_, k) =>
            dot(x + (steady(i * 5 + k, 63) - 0.5) * pitch, base - 0.5 * s, 0.8 * s),
          ).join("")}
          fill={colour(paint.lit)}
        />
      ) : null}
      {week.kind === "break"
        ? RIVER.garland.map((lamp, k) => (
            <Path
              key={lamp}
              d={dot(x + (k - 1.5) * r * 0.48, cy + (k % 2 ? 0.42 : -0.12) * r, 1.4 * s)}
              fill={reached || light.dark ? lamp : colour(lamp)}
            />
          ))
        : null}
    </>
  );
});
