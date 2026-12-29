import { Circle, Defs, G, LinearGradient, Path, Rect, Stop } from "react-native-svg";
import { RIVER } from "../../../ui/tokens";
import type { SceneFrame } from "./drawing";
import { cloudPath, dot, moonPath, n, steady } from "./pen";
import type { SkyNow } from "./useSky";

const STARS = 30;

/** The corner the words stand in: no star behind a letter. */
const WORDS = { width: 124, height: 84 };

/** The sky of a small picture: the sun or the moon and a cloud at the places given, clear of the words at the top left. */
export function SmallSky({
  id,
  frame,
  sky,
  orb,
  cloud,
  words = WORDS.width,
}: {
  id: string;
  frame: SceneFrame;
  sky: SkyNow;
  /** None in a picture of another day. */
  orb: { x: number; y: number } | null;
  cloud: { x: number; y: number };
  /** How far the words reach. */
  words?: number;
}) {
  const { width, height, s } = frame;
  const { light, moon } = sky;
  const [x, y] = [n(orb?.x ?? 0), n(orb?.y ?? 0)];
  // A new moon is no moon: a thin crescent stays, as over the river.
  const phase = Math.min(0.92, Math.max(0.08, moon));
  const stars = Array.from({ length: STARS }, (_, i) => ({
    sx: steady(i, 1) * width,
    sy: steady(i, 2) * height * 0.55,
    r: (0.4 + steady(i, 3) * 0.5) * s,
  })).filter(({ sx, sy }) => (sx > words || sy > WORDS.height) && Math.hypot(sx - x, sy - y) > 16 * s);
  return (
    <>
      <Defs>
        <LinearGradient id={`${id}sky`} x1="0" y1="0" x2="0" y2="1">
          {/* One colour as far down as the words reach. */}
          <Stop offset="0.4" stopColor={light.top} />
          <Stop offset="1" stopColor={light.low} />
        </LinearGradient>
      </Defs>
      <Rect width={width} height={height} fill={`url(#${id}sky)`} />
      {light.night ? (
        <Path d={stars.map(({ sx, sy, r }) => dot(sx, sy, r)).join("")} fill={RIVER.snow} opacity={0.8} />
      ) : null}
      {orb ? (
        <>
          <Circle cx={x} cy={y} r={n(15 * s)} fill={light.orb} opacity={light.night ? 0.04 : 0.08} />
          <Circle cx={x} cy={y} r={n(10 * s)} fill={light.orb} opacity={light.night ? 0.07 : 0.14} />
          {light.night ? (
            <G transform={`translate(${x} ${y}) rotate(-18)`}>
              <Path d={moonPath(phase, 5.6 * s)} fill={light.orb} />
            </G>
          ) : (
            <Circle cx={x} cy={y} r={n(5.6 * s)} fill={light.orb} />
          )}
        </>
      ) : null}
      <Path
        d={cloudPath(cloud.x, cloud.y, 13 * s, 4.4 * s, 9, 3)}
        fill={RIVER.cloud}
        opacity={light.dark ? 0.12 : 0.6}
      />
    </>
  );
}
