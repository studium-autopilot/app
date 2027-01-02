import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { PixelRatio } from "react-native";
import { shallowEqual, useSnapshotSelector } from "../../../../state/store";
import { useNow } from "../../../model/useNow";
import type { Own } from "../model/useOwn";
import type { RoadArt, When } from "../world/art";
import { buildRoad } from "../world/buildRoad";
import { lay } from "../world/laying";
import { STANDS, unturned, type Road } from "../world/roadModel";
import type { Lane, World } from "../world/useWorld";
import { weekStart } from "../world/view";
import { completing, LATE } from "./completing";
import { emptyRoad, ownRoad } from "./ownRoad";
import type { Look } from "./useLook";

/** From one semester's road to the next: five days and the ground between. */
export const LANE = 6.1;
/** How many semesters' roads lie in sight to either side. */
const BESIDE = 2;

/** What lies on the road before anything is known of the student: tiles that say what they are, or only their places. */
export type Laying = "said" | "empty";

/** When the first flags are set up, in seconds after the first tile. */
const FLAGS = 0.55;
/** And on the finished week, once its tiles have come down. */
const FLAGGED = 1.5;
/** A turn of the tiles waits this long, in ms: the page has begun to go by then. */
const TURNS = 60;
/** The answer runs down the road from the town to the student's feet, as the mark flies. */
const ANSWER: When = (box, week) => Math.max(0, 2 - week) * 0.2 + box.x / 900 + ((box.y * 7) % 10) / 160;

interface How {
  x: number;
  /** Milliseconds until the tiles turn; null where the first flight says when. */
  after: number | null;
  flags: number | null;
  lettered?: number;
  when?: When;
  beside?: readonly Lane[];
  /** What it turns over from, where that isn't the road before it. */
  from?: Road;
}

/** The roads, made from what the app knows, and laid on the ground one after the other. */
export function useRoads(input: {
  /** False until the mark stands on the screen: making the road would hold the splash up. */
  begun: boolean;
  look: Look;
  world: World;
  laying: Laying;
  own: Own | null;
  /** How long after a choice its tiles turn over, in ms: once the camera is nearly there. */
  turns: number;
  /** The student is signed in: the app's own timetable is theirs. */
  signed: boolean;
  still: boolean;
}) {
  const { begun, look, world, laying, own, turns, signed, still } = input;
  const { calendar, catalog, timetable, published } = useSnapshotSelector(
    (s) => ({
      ...{ calendar: s.study.calendar, catalog: s.study.catalog },
      ...{ timetable: s.timetable, published: s.published },
    }),
    shallowEqual,
  );
  const { today } = useNow();
  const [first, setFirst] = useState<RoadArt | null>(null);
  const last = useRef<RoadArt | null>(null);
  const shown = useRef("");
  const visited = useRef({ of: "", roads: new Map<number, RoadArt>() });
  const at = useRef(0);
  /** The week is complete, as Heute has it: it stays the last one, whatever still comes in under it. */
  const finished = useRef(false);
  const measures = useMemo(
    () => ({
      ...{ calendar, today, minute: 0 },
      ...{ column: look.column, hour: look.hour, codes: look.codes, pixel: 1 / PixelRatio.get() },
    }),
    [calendar, today, look],
  );
  const sample = useMemo(() => {
    if (!begun) return null;
    const of = (said: Laying) => buildRoad({ ...measures, catalog, timetable: null, modules: [], sample: said });
    return { said: of("said"), empty: of("empty") };
    // The answer brings another catalog; what kinds of things there are stays the same.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [begun, measures]);
  const put = useCallback(
    (road: Road, key: string, { x, after, flags, lettered, when, beside, from }: How) => {
      if (key === shown.current) return null;
      shown.current = key;
      const before = last.current;
      const art = look.art(road, {
        from: from ?? before?.road ?? null,
        ...(lettered ? { lettered } : {}),
        ...(when ? { when } : {}),
      });
      last.current = art;
      const deeper = before ? before.depth - art.depth : 0;
      lay(world, [...(beside ?? []), { x, art, fresh: true }], { after, still, flags, deeper });
      return art;
    },
    [look, world, still],
  );

  useEffect(() => {
    if (own || !sample) return;
    const said = laying === "said";
    const begins = last.current === null;
    // The first page's road is pushed far ahead: its tiles have words up to the horizon.
    const words = said ? { lettered: Number.POSITIVE_INFINITY } : {};
    const how = { x: 0, after: begins ? null : TURNS, flags: said ? FLAGS : null, ...words };
    at.current = 0;
    const art = put(sample[laying], `${laying} ${look.key}`, how);
    if (begins && art) setFirst(art);
  }, [own, laying, sample, look, put]);

  // The moment of a choice: what comes of it in the store follows a little later, and turns over no sooner for that.
  const due = useRef(0);
  const choice = own && JSON.stringify([own.catalog.id, own.semester, own.track]);
  useEffect(() => {
    due.current = Date.now() + turns;
    // `turns` is the choice's own.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [choice]);
  const heute = signed && timetable.series.length > 0 ? timetable : null;
  useEffect(() => {
    if (!own || !sample || finished.current) return;
    const road = ownRoad(own, { published, calendar }, measures, heute);
    const key = JSON.stringify([choice, road.key, road.depth, look.key]);
    if (key === shown.current) return;
    // Another programme's roads are not this one's.
    const of = `${own.catalog.id} ${look.key}`;
    if (visited.current.of !== of) visited.current = { of, roads: new Map() };
    const { roads } = visited.current;
    const bare = look.art(emptyRoad(own, measures), { bare: true });
    const placeOf = (semester: number) => (semester - own.first) * LANE;
    const beside: Lane[] = [];
    for (let n = own.semester + BESIDE; n >= Math.max(1, own.semester - BESIDE); n--)
      if (n !== own.semester) beside.push({ x: placeOf(n), art: roads.get(n) ?? bare, fresh: false });
    const x = placeOf(own.semester);
    // A road to the side begins as its own empty places, not as the one we come from.
    if (at.current !== x) last.current = roads.get(own.semester) ?? bare;
    at.current = x;
    const after = Math.max(40, due.current - Date.now());
    const art = put(road, key, { x, after, beside, flags: null, when: ANSWER });
    if (art) roads.set(own.semester, art);
  }, [own, choice, sample, published, calendar, measures, heute, look, put]);
  return {
    first,
    /** From one week of the opening to the next, on the ground. */
    week: weekStart(1, 1, sample?.said.depth ?? 0),
    road: sample?.said ?? null,
    measures,
    /**
     * The week as Heute has it, in the place of what is published; false where nothing changes by it. `news` is the tile that
     * turns before the camera. `gone`: it lies there for so many seconds already, none of that has turned yet, and now the app
     * knows more; infinite once everything has turned.
     */
    complete: (road: Road, news: string | null, gone = 0): boolean => {
      const before = last.current?.road;
      const late = !Number.isFinite(gone);
      finished.current = true;
      put(road, `heute ${road.key}`, {
        ...{ x: at.current, after: 0, flags: gone > 0 ? STANDS : FLAGGED },
        ...(before && gone > 0 && !late ? { from: unturned(before) } : {}),
        when: late ? LATE : completing(news, gone),
      });
      return before?.key !== road.key;
    },
  };
}
