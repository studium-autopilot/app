/**
 * What the picture is drawn from, the same objects for as long as they say the same: each refresh hands the page new ones, and
 * every path of the town would be drawn again for them.
 */
import { useMemo } from "react";
import type { HillView } from "../hill/hillModel";
import { walkShapes } from "../hill/walkShapes";
import { frameFor, type Frame } from "../river/frame";
import type { River } from "../river/riverModel";
import type { SceneFrame, Shape } from "../scene/drawing";
import type { Light } from "../scene/light";

export function useFrame(width: number, { start, days }: Pick<River, "start" | "days">, words: number): Frame {
  return useMemo(() => frameFor(width, { start, days }, words), [width, start, days, words]);
}

/** The way up the Österberg, as far as `from`; nothing where the app knows no grades. */
export function useWay(
  frame: SceneFrame,
  light: Light,
  month: number,
  hill: Pick<HillView, "here" | "goal" | "reached"> | null,
  from: number,
): readonly Shape[] {
  const known = hill !== null;
  const goal = hill?.goal ?? null;
  const reached = hill !== null && hill.reached && from === hill.here;
  return useMemo(
    () => (known ? walkShapes(frame, light, { here: from, goal, reached, month }) : []),
    [frame, light, known, from, goal, reached, month],
  );
}
