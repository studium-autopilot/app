import { useMemo } from "react";
import { backdropShapes } from "../church/backdrop";
import { SmallScene } from "../scene/SmallScene";
import type { SkyNow } from "../scene/useSky";
import { deskFrame, deskShapes, deskSky, type DeskFacts } from "./deskShapes";

export interface DeskSceneProps extends DeskFacts {
  width: number;
  height: number;
  sky: SkyNow;
  moving: boolean;
}

/** The desk before the old town; the pen, the tea's steam and the cat move. */
export function DeskScene({ width, height, sky, moving, books, cards, idle, working }: DeskSceneProps) {
  const { light } = sky;
  const frame = useMemo(() => deskFrame(width, height), [width, height]);
  const town = useMemo(() => backdropShapes({ ...frame, ground: frame.ground - frame.s }, light), [frame, light]);
  const desk = useMemo(
    () => deskShapes(frame, light, { books, cards, idle, working }),
    [frame, light, books, cards, idle, working],
  );
  const shapes = useMemo(() => [...town, ...desk.shapes], [town, desk]);
  return (
    <SmallScene frame={frame} sky={sky} {...deskSky(frame)} shapes={shapes} labels={desk.labels} moving={moving} />
  );
}
