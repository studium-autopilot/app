import { memo } from "react";
import { ClipPath, Defs, G, LinearGradient, Path, Rect, Stop, Use } from "react-native-svg";
import { mix, RIVER, TREE_YEAR, type TreePaint } from "../../../../ui/tokens";
import type { Frame } from "../frame";
import type { Light } from "../../scene/light";
import { box, dot, n, steady } from "../../scene/pen";
import type { River } from "../riverModel";
import { Bridge } from "./Bridge";
import { Church, Hills, Tower } from "./Landmarks";
import { Swans, WallSitters } from "./Marks";
import { PlaneTree } from "./PlaneTree";
import { Town } from "./Town";

export interface LandProps {
  /** Unlike any other picture's: its gradients and its reflection are found by it. */
  id: string;
  river: River;
  frame: Frame;
  light: Light;
  /** The index of the week the boat is in. */
  at: number;
  minute: number;
}

/** Everything that stands still: the hills, the town, a tree per week, the quay, the water with all of it upside down, the bridges. */
export const Land = memo(function Land({ id, river, frame, light, at, minute }: LandProps) {
  const { width, height, s, base, water, pitch } = frame;
  const month = river.weeks[at]?.month ?? 1;
  const cold = month >= 11 || month <= 3;
  const snowy = month === 12 || month <= 2;
  const paint = TREE_YEAR[month - 1] as TreePaint;
  const green = {
    fill: light.paint(paint.leaf > 0.3 ? mix(paint.lit, paint.dark, 0.35) : RIVER.vineyard, 0.22),
    share: paint.leaf,
  };
  const depth = height - water;
  return (
    <>
      <Defs>
        <LinearGradient id={`${id}water`} x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor={light.waterTop} />
          <Stop offset="1" stopColor={light.waterLow} />
        </LinearGradient>
        <LinearGradient id={`${id}deep`} x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor={light.waterTop} stopOpacity={0.18} />
          <Stop offset="0.8" stopColor={light.waterLow} stopOpacity={1} />
        </LinearGradient>
        <ClipPath id={`${id}river`}>
          <Rect x={0} y={water} width={width} height={depth} />
        </ClipPath>
      </Defs>
      <G id={`${id}land`}>
        <Hills frame={frame} light={light} />
        <Church frame={frame} light={light} minute={minute} />
        <Town frame={frame} light={light} green={green} cold={cold} />
        <Tower frame={frame} light={light} foliage={green} />
        {river.weeks.map((week, i) => (
          <PlaneTree
            key={week.monday}
            week={week}
            i={i}
            x={frame.x(week.monday) + pitch * 0.43}
            base={base}
            s={s}
            pitch={pitch}
            light={light}
            reached={i <= at}
          />
        ))}
      </G>
      <Rect y={base} width={width} height={n(water - base)} fill={light.paint(RIVER.quay, 0.08)} />
      <Path
        d={Array.from({ length: Math.ceil(width / (9 * s)) }, (_, i) =>
          box(i * 9 * s + (i % 2) * 2 * s, base + (2.6 + (i % 2) * 2) * s, 5 * s, 0.5 * s),
        ).join("")}
        fill={light.shade}
        opacity={0.24}
      />
      <Rect y={base} width={width} height={n(1.7 * s)} fill={light.paint(snowy ? RIVER.snow : RIVER.quayEdge, 0.05)} />
      {month >= 5 && month <= 9 && !light.night ? (
        <WallSitters x={width * 0.44} base={base} s={s} light={light} />
      ) : null}
      <Rect y={water} width={width} height={depth} fill={`url(#${id}water)`} />
      <G clipPath={`url(#${id}river)`}>
        <G transform={`translate(0 ${n(water + base * 0.8)}) scale(1 -0.8)`} opacity={0.5}>
          <Use href={`#${id}land`} />
        </G>
        {/* The light of the windows runs down the water. */}
        {light.windows > 0.2 ? (
          <Path
            d={Array.from({ length: Math.round(width / (13 * s)) }, (_, i) =>
              box(
                width * 0.3 + i * 11 * s + steady(i, 91) * 7 * s,
                water + (3 + steady(i, 92) * 4) * s,
                1.5 * s,
                (7 + steady(i, 93) * 13) * s,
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
              dot(steady(i, 95) * width * 0.9, water + (9 + steady(i, 96) * 26) * s, 0.9 * s),
            ).join("")}
            fill={light.paint(paint.lit)}
          />
        ) : null}
      </G>
      <Swans x={width * 0.91} y={height - 25 * s} s={s} light={light} />
      {river.bridges.map((bridge) => {
        const span = { from: frame.x(bridge.start), to: frame.x(bridge.end) };
        return span.to - span.from > 12 * s ? (
          <Bridge
            key={bridge.start}
            frame={frame}
            light={light}
            span={span}
            reached={(river.weeks[at]?.monday ?? "") >= bridge.start}
            month={Number(bridge.start.slice(5, 7))}
          />
        ) : null;
      })}
    </>
  );
});
