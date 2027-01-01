import { Circle, Defs, G, LinearGradient, Path, Rect, Stop } from "react-native-svg";
import { WIDE, type Frame } from "../frame";
import type { Light } from "../../scene/light";
import { cloudPath, moonPath, n, steady } from "../../scene/pen";
import type { Sun } from "../../scene/sun";
import { RIVER } from "../../../../ui/tokens";

const STARS = 48;

/** The sky with the sun or the moon, between the church's spire and the tower on the hill, clear of the words at the left. */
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
  const { width, base, water, words, s } = frame;
  const day = Math.max(-1, Math.min(1, sun.hourAngle / 90));
  const up = Math.min(1, Math.max(0, sun.altitude) / 30);
  const x = width * (width >= WIDE ? 0.68 : 0.75) - (light.night ? 0 : day * 16 * s);
  const y = base - (light.night ? 108 : 64 + 48 * up);
  // A new moon is no moon: a thin crescent stays, so the night has its light.
  const phase = moon < 0.08 ? 0.08 : moon > 0.92 ? 0.92 : moon;
  const clear = (sx: number, sy: number) => sy > words || (sy > words * 0.55 && sx > width * 0.6);
  return (
    <>
      <Defs>
        <LinearGradient id={`${id}sky`} x1="0" y1="0" x2="0" y2="1">
          {/* One colour as far down as the words reach. */}
          <Stop offset={n(Math.min(0.7, words / water))} stopColor={light.top} />
          <Stop offset="1" stopColor={light.low} />
        </LinearGradient>
      </Defs>
      <Rect width={width} height={water} fill={`url(#${id}sky)`} />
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

/** Two long clouds at the right end of the sky, drawn once and moved as one. */
export function Clouds({ frame, light }: { frame: Frame; light: Light }) {
  const { width, base, s } = frame;
  const fill = light.paint(RIVER.cloud, light.dark ? 0.45 : 0.1);
  return (
    <G opacity={light.night ? 0.16 : 0.6}>
      {[
        [0.82, 118, 20],
        [0.93, 103, 19],
      ].map(([x = 0, h = 0, r = 0], i) => (
        <G key={x}>
          <Path d={cloudPath(width * x, base - h, r * s, 4.4 * s, 11, i + 60)} fill={fill} />
          <Path d={cloudPath(width * x + 7 * s, base - h - 3.6 * s, r * 0.46 * s, 4.4 * s, 8, i + 70)} fill={fill} />
        </G>
      ))}
    </G>
  );
}
