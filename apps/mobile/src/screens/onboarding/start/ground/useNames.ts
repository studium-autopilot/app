import { useCallback, useEffect, useRef, useState } from "react";
import { groundAt, project } from "../world/camera";
import { join, part, relay, unjoin } from "../world/listing";
import { anchored, layNames, reach, ROW_DEEP, type NameList, type NameRow } from "../world/names";
import { rehearse } from "../world/rehearsal";
import { namesScale, namesShot, type Frame, type Shot } from "../world/shots";
import type { World } from "../world/useWorld";
import type { From, ListInput } from "./scene";
import type { Look } from "./useLook";

/** The row under a finger, or where a row stands on the screen. */
export interface RowPlace {
  key: string;
  title: string;
  row: NameRow;
  x: number;
  y: number;
  width: number;
  height: number;
}

/** The road has come to rest by then, in ms. */
const EARLY = 3200;
/** How far on the screen it is from one row to the next, about. */
const APART = 78;
/** How high a row's words stand over the ground. */
const WORDS = 0.13;
/** The sizes of the faces a name is set in (`worldPaints`), in hundredths of a unit. */
const SIZES = { name: 32, small: 27, fine: 22 } as const;

const sizeOf = (font: string) => (font in SIZES ? SIZES[font as keyof typeof SIZES] : SIZES.fine);

/** The list on the ground: laid out, moved, found under the finger. */
export function useNames(input: {
  list: ListInput;
  /** The ground moves: before that the list is an ordinary page. */
  moves: boolean;
  /** The opening stands: the list is laid out for the first time while nobody waits for it. */
  early: boolean;
  world: World;
  look: Look;
  frame: Frame;
  lane: number;
  still: boolean;
  /** Laid out for the first time: what comes later can be drawn once unseen. */
  onLaid: (list: NameList, far: number) => Promise<void>;
}) {
  const { list: asked, moves, early, world, look, frame, lane, still, onLaid } = input;
  const { items, page } = asked;
  const on = asked.on && moves;
  const laid = useRef<NameList | null>(null);
  const [list, setList] = useState<NameList | null>(null);
  const was = useRef(false);
  const chosen = useRef<string | null>(null);
  /** Which row this week's days become: one that stands near the foot of the page. */
  const anchor = Math.max(3, Math.round((frame.height - frame.names) / APART) - 2);
  useEffect(() => {
    if (!on) return void (was.current = false);
    const last = laid.current;
    const fresh = !was.current;
    was.current = true;
    chosen.current = null;
    const before = fresh || !last ? null : { list: last, moved: world.moved.value };
    const at = fresh ? (last?.taken ? last.anchor : anchor) : (last?.anchor ?? anchor);
    const next = { ...layNames(items, look.measure(), at, before), x: lane };
    laid.current = next;
    setList(next);
    const cam = namesShot(frame, lane, reach(next).far);
    if (fresh) join(world, next, cam, still);
    else relay(world, next, cam, still);
    // `page` says which items they are; the page's own size lays them anew.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [on, page, frame, look, lane]);

  useEffect(() => {
    if (!early || laid.current) return;
    const id = setTimeout(() => {
      const first = { ...layNames(items, look.measure(), anchor, null), x: lane };
      world.list.value = first;
      void onLaid(first, reach(first).far).then(() => rehearse(world));
    }, EARLY);
    return () => clearTimeout(id);
    // Once: what it lays out is laid out again as the page opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [early]);

  const scale = namesScale(frame);
  const ends = list ? reach(list) : { far: 0, near: 0 };
  const camera = (rolled: number) => {
    const cam = namesShot(frame, lane, ends.far);
    return { ...cam, ty: cam.ty - rolled };
  };
  const placed = (row: NameRow, rolled: number): RowPlace => {
    const cam = camera(rolled);
    const far = project(cam, lane, row.to.y + ROW_DEEP, 0);
    const near = project(cam, lane, row.to.y, 0);
    const right = project(cam, lane + 5, row.to.y, 0);
    const item = items.find((one) => one.key === row.key);
    const words = item?.kind === "name" ? [item.degree, item.name, item.meta] : [item?.name];
    return {
      ...{ row, key: row.key, title: words.filter(Boolean).join(", ") },
      ...{ x: near.x, y: far.y, width: right.x - near.x, height: near.y - far.y },
    };
  };
  /** Away from the list: as the chosen row's week, or as before where nothing was chosen. */
  const leave = useCallback(
    (shot: Shot) => {
      const taken = chosen.current !== null && laid.current ? anchored(laid.current, chosen.current) : null;
      if (!taken) return unjoin(world, shot, still);
      laid.current = taken.list;
      part(world, { ...taken.list, x: lane }, taken.by, shot, still);
    },
    [world, still, lane],
  );
  return {
    on,
    scale,
    leave,
    /** How far the finger has to push the list to see its end over `foot`, in points. */
    travel: (foot: number) => {
      const cam = camera(0);
      // How much of the list the page shows between its title and `foot`.
      const shows = groundAt(cam, cam.px, frame.names).y - groundAt(cam, cam.px, foot).y;
      return Math.max(0, ends.far - ends.near - shows) * scale;
    },
    rowAt: (x: number, y: number, rolled: number): NameRow | null => {
      const point = groundAt(camera(rolled), x, y);
      if (point.x < lane - 0.1 || point.x > lane + 5.1) return null;
      const under = (row: NameRow) =>
        row.rank >= 0 && point.y >= row.to.y - 0.04 && point.y <= row.to.y + ROW_DEEP + 0.04;
      return list?.rows.find(under) ?? null;
    },
    /** The rows that stand on the screen, for those who don't see them. */
    seen: (rolled: number, foot: number): RowPlace[] =>
      (list?.rows ?? [])
        .filter((row) => row.rank >= 0)
        .map((row) => placed(row, rolled))
        .filter((one) => one.y > frame.names - 20 && one.y + one.height < foot),
    /** The end of the list on the screen: what is said about it stands there. */
    end: () => project(camera(0), lane, ends.near, 0).y,
    /** The student's choice: where its words begin and how large they stand, for the title that flies on from there. */
    choose: (row: NameRow, rolled: number): From | null => {
      chosen.current = row.key;
      const first = row.lines[0];
      if (!first || row.kind !== "name") return null;
      const at = project(camera(rolled), lane + first.x / 100, row.to.y + first.y / 100, WORDS);
      return { x: at.x, base: at.y, size: (sizeOf(first.font) * at.scale) / 100 };
    },
  };
}

export type Names = ReturnType<typeof useNames>;
