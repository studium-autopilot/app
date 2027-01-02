import { useEffect, useRef, useState, type ReactNode } from "react";
import { useSharedValue, withTiming } from "react-native-reanimated";
import { FADES } from "../parts/Show";
import type { RoadArt } from "../world/art";
import type { Camera } from "../world/camera";
import type { Frame } from "../world/shots";
import { firstPicture, warmOpening } from "../world/warm";
import { FirstPicture, WakesChip } from "./FirstPicture";
import type { Look } from "./useLook";

/** By when the first picture comes, how long it takes to come clear, and when the ground is made ready behind it, in ms. */
const LATEST = 1500;
const CLEARS = 420;
const STANDS = 950;

/**
 * How the road comes, behind a page that has long been there: as a picture first, and once the canvas under it can move without
 * holding anything up, as itself.
 */
export function useDawn(input: {
  /** The road of the first page, as soon as it is made. */
  art: RoadArt | null;
  look: Look;
  frame: Frame;
  /** Where the camera stands then, and today's column. */
  cam: Camera;
  today: number;
  still: boolean;
  /** A list stands on the page meanwhile: it needs the page for itself. */
  hidden: boolean;
}): {
  /** It lies there as a picture at least: the mark may fly ahead over it. */
  stands: boolean;
  /** The canvas may be laid under the picture now. */
  ready: boolean;
  picture: ReactNode;
  /** The ground can't be drawn here, and something else has to stand for it: only in the Windows app (`useDawn.web.tsx`). */
  never: boolean;
  /** The ground moves: the picture goes, at once or under the eye. */
  lift: (atOnce: boolean) => void;
} {
  const { art, look, frame, cam, today, still, hidden } = input;
  const dawn = useSharedValue(0);
  const [painted, setPainted] = useState<{ uri: string | null; of: Frame } | null>(null);
  const [stands, setStands] = useState(false);
  const [wakes, setWakes] = useState(false);
  const [ready, setReady] = useState(false);
  const [gone, setGone] = useState(false);
  const latest = useRef({ art, look, frame });
  useEffect(() => {
    latest.current = { art, look, frame };
  });
  const made = art !== null;
  useEffect(() => {
    const { art: road, look: of, frame: page } = latest.current;
    if (!road) return;
    const uri = firstPicture(road, of.paints(), page, cam, still);
    setPainted({ uri, of: page });
    // Whatever becomes of the picture, the road comes.
    const id = setTimeout(() => setStands(true), uri ? LATEST : 0);
    return () => clearTimeout(id);
    // Once, for the first page.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [made]);
  useEffect(() => {
    if (!stands) return;
    dawn.value = withTiming(1, { duration: CLEARS, ...FADES });
    // The chip is busy then, and nothing should move: by now the picture has come clear, and the mark is in its place.
    const id = setTimeout(() => {
      const { art: road, look: of, frame: page } = latest.current;
      setWakes(true);
      if (road) void warmOpening(road, of, page, today).then(() => setReady(true));
    }, STANDS);
    return () => clearTimeout(id);
    // Once, as it comes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stands]);
  return {
    ...{ stands, ready, never: false },
    picture: gone ? null : (
      <>
        {painted?.uri ? (
          <FirstPicture
            uri={painted.uri}
            dawn={dawn}
            // An iPad turned round in the first second: the picture is another page's.
            hidden={hidden || painted.of.width !== frame.width || painted.of.height !== frame.height}
            onLoad={() => setStands(true)}
          />
        ) : null}
        {wakes ? <WakesChip /> : null}
      </>
    ),
    lift: (atOnce) => {
      if (atOnce) return setGone(true);
      dawn.value = withTiming(0, { duration: 240, ...FADES });
      setTimeout(() => setGone(true), 260);
    },
  };
}
