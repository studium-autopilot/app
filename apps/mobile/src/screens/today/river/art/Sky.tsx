import { Circle, Defs, G, LinearGradient, Path, Rect, Stop } from "react-native-svg";
import type { Frame } from "../frame";
import type { Light } from "../light";
import { cloudPath, n, steady } from "../pen";
import type { Sun } from "../sun";
import { RIVER } from "../../../../ui/tokens";

const STARS = 48;

/** The lit part of the moon at `phase` (0 new, 0.5 full), `r` large, around 0/0. */
export function moonPath(phase: number, r: number): string {
  const waxing = phase < 0.5;
  const terminator = Math.cos(phase * 2 * Math.PI) * r;
  // The outer half circle on the lit side, then back along the edge of the shadow.
  const crescent = terminator > 0;
  return `M0 ${n(-r)}A${n(r)} ${n(r)} 0 0 ${waxing ? 1 : 0} 0 ${n(r)}A${n(Math.abs(terminator))} ${n(r)} 0 0 ${crescent === waxing ? 0 : 1} 0 ${n(-r)}Z`;
}

/** The sky with the sun or the moon, clear of the words at the top left and right. */
export function Sky({
  id,
  frame,
  light,
  sun,
  moon,
}: {
  id: string;
  frame: Frame;
  light: Light;
  sun: Sun;
  moon: number;
}) {
  const { width, base, s } = frame;
  const day = Math.max(-1, Math.min(1, sun.hourAngle / 90));
  const x = light.night ? width * 0.6 : width * (0.63 - day * 0.2);
  const y = light.night ? base * 0.4 : base * (0.62 - Math.min(1, Math.max(0, sun.altitude) / 30) * 0.23);
  // A new moon is no moon: a thin crescent stays, so the night has its light.
  const phase = moon < 0.08 ? 0.08 : moon > 0.92 ? 0.92 : moon;
  const clear = (sx: number, sy: number) => sy > base * 0.42 || (sx > width * 0.64 && sx < width * 0.74);
  return (
    <>
      <Defs>
        <LinearGradient id={`${id}sky`} x1="0" y1="0" x2="0" y2="1">
          {/* One colour as far down as the words reach. */}
          <Stop offset="0.4" stopColor={light.top} />
          <Stop offset="1" stopColor={light.low} />
        </LinearGradient>
      </Defs>
      <Rect width={width} height={frame.water} fill={`url(#${id}sky)`} />
      {light.night
        ? Array.from({ length: STARS }, (_, i) => ({
            i,
            sx: steady(i, 11) * width,
            sy: steady(i, 12) * base * 0.66,
          }))
            .filter(({ sx, sy }) => clear(sx, sy))
            .map(({ i, sx, sy }) => (
              <Circle
                key={i}
                cx={n(sx)}
                cy={n(sy)}
                r={n(0.5 + steady(i, 13) * 0.7)}
                fill={RIVER.snow}
                opacity={n(0.35 + steady(i, 14) * 0.5)}
              />
            ))
        : null}
      <Circle cx={n(x)} cy={n(y)} r={n(34 * s)} fill={light.orb} opacity={0.08} />
      <Circle cx={n(x)} cy={n(y)} r={n(20 * s)} fill={light.orb} opacity={0.14} />
      {light.night ? (
        <G transform={`translate(${n(x)} ${n(y)}) rotate(-18)`}>
          <Circle r={n(8.4 * s)} fill={light.orb} opacity={0.12} />
          <Path d={moonPath(phase, 8.4 * s)} fill={light.orb} />
        </G>
      ) : (
        <Circle cx={n(x)} cy={n(y)} r={n(10 * s)} fill={light.orb} />
      )}
    </>
  );
}

/** Three long clouds, drawn once and moved as one. */
export function Clouds({ frame, light }: { frame: Frame; light: Light }) {
  const { width, base, s } = frame;
  const fill = light.paint(RIVER.cloud, light.dark ? 0.45 : 0.1);
  return (
    <G opacity={light.night ? 0.16 : 0.6}>
      {[
        [0.2, 0.5, 30],
        [0.78, 0.44, 22],
        [0.9, 0.55, 26],
      ].map(([x = 0, y = 0, r = 0], i) => (
        <G key={x}>
          <Path d={cloudPath(width * x, base * y, r * s, 4.4 * s, 11, i + 60)} fill={fill} />
          <Path d={cloudPath(width * x + 7 * s, base * y - 3.6 * s, r * 0.46 * s, 4.4 * s, 8, i + 70)} fill={fill} />
        </G>
      ))}
    </G>
  );
}
