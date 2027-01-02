import { memo } from "react";
import { ClipPath, Defs, G, LinearGradient, Path, Rect, Stop } from "react-native-svg";
import { RIVER, TREE_YEAR } from "../../../../ui/tokens";
import type { Shape } from "../../scene/drawing";
import { Paths } from "../../scene/Layers";
import type { Light } from "../../scene/light";
import { box, dot, n, steady } from "../../scene/pen";
import type { Frame } from "../frame";
import { Swans } from "./Marks";

export interface WaterProps {
  /** Unlike any other picture's: its gradients are found by it. */
  id: string;
  frame: Frame;
  light: Light;
  /** 1–12. */
  month: number;
  /** What stands on the bank, to be seen in the water upside down. */
  shapes: readonly Shape[];
}

/** How tall the mirrored land is: the water is seen from above. */
const SQUAT = 0.6;

/** The quay and the Neckar with the town in it. */
export const Water = memo(function Water({ id, frame, light, month, shapes }: WaterProps) {
  const { width, height, s, base, water } = frame;
  const depth = height - water;
  const snowy = month === 12 || month <= 2;
  return (
    <>
      <Defs>
        <LinearGradient id={`${id}water`} x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor={light.waterTop} />
          <Stop offset="1" stopColor={light.waterLow} />
        </LinearGradient>
        <LinearGradient id={`${id}deep`} x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor={light.waterTop} stopOpacity={0.18} />
          <Stop offset="0.68" stopColor={light.waterLow} stopOpacity={1} />
        </LinearGradient>
        <ClipPath id={`${id}river`}>
          <Rect x={0} y={water} width={width} height={depth} />
        </ClipPath>
      </Defs>
      <Rect y={base} width={width} height={n(water - base)} fill={light.paint(RIVER.quay, 0.08)} />
      <Path
        d={Array.from({ length: Math.ceil(width / (9 * s)) }, (_, i) =>
          box(i * 9 * s + (i % 2) * 2 * s, base + (2.6 + (i % 2) * 2) * s, 5 * s, 0.5 * s),
        ).join("")}
        fill={light.shade}
        opacity={0.24}
      />
      <Rect y={base} width={width} height={n(1.7 * s)} fill={light.paint(snowy ? RIVER.snow : RIVER.quayEdge, 0.05)} />
      <Rect y={water} width={width} height={depth} fill={`url(#${id}water)`} />
      <G clipPath={`url(#${id}river)`}>
        <G transform={`translate(0 ${n(water + base * SQUAT)}) scale(1 -${SQUAT})`} opacity={0.45}>
          <Paths shapes={shapes} />
        </G>
        {/* The light of the windows runs down the water. */}
        {light.windows > 0.2 ? (
          <Path
            d={Array.from({ length: Math.round(width / (24 * s)) }, (_, i) =>
              box(
                width * 0.3 + i * 11 * s + steady(i, 91) * 7 * s,
                water + (3 + steady(i, 92) * 4) * s,
                1.5 * s,
                (6 + steady(i, 93) * 10) * s,
              ),
            ).join("")}
            fill={RIVER.glow}
            opacity={n(light.windows * 0.42)}
          />
        ) : null}
        <Rect y={water} width={width} height={depth} fill={`url(#${id}deep)`} />
        {month === 10 || month === 11 ? (
          <Path
            d={Array.from({ length: 12 }, (_, i) =>
              dot(steady(i, 95) * width * 0.9, water + (9 + steady(i, 96) * 24) * s, 0.9 * s),
            ).join("")}
            fill={light.paint(TREE_YEAR[month - 1]?.lit ?? RIVER.quayEdge)}
          />
        ) : null}
      </G>
      <Swans x={width * 0.92} y={height - 22 * s} s={s} light={light} />
    </>
  );
});
