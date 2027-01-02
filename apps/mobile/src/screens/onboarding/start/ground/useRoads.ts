import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { PixelRatio } from "react-native";
import { useSnapshotSelector } from "../../../../state/store";
import { useNow } from "../../../model/useNow";
import type { RoadArt } from "../world/art";
import { buildRoad } from "../world/buildRoad";
import { lay } from "../world/laying";
import type { Road } from "../world/roadModel";
import type { World } from "../world/useWorld";
import { weekStart } from "../world/view";
import type { Look } from "./useLook";

/** What lies on the road before anything is known of the student: tiles that say what they are, or only their places. */
export type Laying = "said" | "empty";

/** When the first flags are set up, in seconds after the first tile. */
const FLAGS = 0.55;
/** A turn of the tiles waits this long, in ms: the page has begun to go by then. */
const TURNS = 60;

/** The roads, made from what the app knows, and laid on the ground one after the other. */
export function useRoads(input: {
  /** False until the mark stands on the screen: making the road would hold the splash up. */
  begun: boolean;
  look: Look;
  world: World;
  laying: Laying;
  still: boolean;
}) {
  const { begun, look, world, laying, still } = input;
  const calendar = useSnapshotSelector((s) => s.study.calendar);
  const catalog = useSnapshotSelector((s) => s.study.catalog);
  const { today } = useNow();
  const [first, setFirst] = useState<RoadArt | null>(null);
  const last = useRef<RoadArt | null>(null);
  const sample = useMemo(() => {
    if (!begun) return null;
    const of = (said: Laying) =>
      buildRoad({
        ...{ calendar, catalog, today, minute: 0, timetable: null, modules: [], sample: said },
        ...{ column: look.column, hour: look.hour, pixel: 1 / PixelRatio.get() },
      });
    return { said: of("said"), empty: of("empty") };
    // The answer brings another catalog; what kinds of things there are stays the same.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [begun, calendar, today, look]);
  const put = useCallback(
    (road: Road, how: { after: number | null; flags: number | null; lettered?: number }) => {
      const before = last.current;
      const { after, flags, lettered } = how;
      const art = look.art(road, { from: before?.road ?? null, ...(lettered ? { lettered } : {}) });
      last.current = art;
      const deeper = before ? before.depth - art.depth : 0;
      lay(world, [{ x: 0, art, fresh: true }], { after, still, flags, deeper });
      return art;
    },
    [look, world, still],
  );
  useEffect(() => {
    if (!sample) return;
    const said = laying === "said";
    const begins = last.current === null;
    // The first page's road is pushed far ahead: its tiles have words up to the horizon.
    const words = said ? { lettered: Number.POSITIVE_INFINITY } : {};
    const art = put(sample[laying], { after: begins ? null : TURNS, flags: said ? FLAGS : null, ...words });
    if (begins) setFirst(art);
  }, [laying, sample, put]);
  return {
    first,
    /** From one week of the opening to the next, on the ground. */
    week: weekStart(1, 1, sample?.said.depth ?? 0),
    road: sample?.said ?? null,
  };
}
