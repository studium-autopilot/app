import { useMemo } from "react";
import { SmallScene } from "../scene/SmallScene";
import type { SkyNow } from "../scene/useSky";
import { backdropShapes } from "./backdrop";
import { churchFrame, type ChurchFacts } from "./churchFrame";
import { churchShapes } from "./churchShapes";
import { FallingStones } from "./FallingStones";
import type { Stone } from "./stones";

export interface ChurchSceneProps extends ChurchFacts {
  width: number;
  height: number;
  sky: SkyNow;
  /** New stones on their way down to the wall. */
  falling: readonly Stone[];
  onLanded: () => void;
  moving: boolean;
}

/** The church in the old town; the load on its rope and the mason's arm move, and new stones fall over it. */
export function ChurchScene(props: ChurchSceneProps) {
  const { width, height, sky, laid, waiting, minute, falling, onLanded, moving } = props;
  const { light, sun } = sky;
  const frame = useMemo(() => churchFrame(width, height), [width, height]);
  const shapes = useMemo(
    () => [...backdropShapes(frame, light), ...churchShapes(frame, light, { laid, waiting, minute })],
    [frame, light, laid, waiting, minute],
  );
  const { s, left, ground } = frame;
  // Between the choir's roof and the tower.
  const over = light.night ? 67 : 60 + 6 * Math.min(1, Math.max(0, sun.altitude) / 15);
  return (
    <SmallScene
      frame={frame}
      sky={sky}
      orb={{ x: left + 109 * s, y: ground - over * s }}
      cloud={{ x: left + 168 * s, y: 30 * s }}
      shapes={shapes}
      moving={moving}
    >
      {falling.length ? (
        <FallingStones
          key={`${laid}+${falling.length}`}
          frame={frame}
          light={light}
          stones={falling}
          onLanded={onLanded}
        />
      ) : null}
    </SmallScene>
  );
}
