import type { Block, Change, Face } from "./art";
import type { Moment } from "./moments";
import { NEVER, STANDS, type RoadBox, type RoadWeek } from "./roadModel";

/** From this week on a week's boxes are one picture. */
const ONE_BY_ONE = 3;
/** Boxes further off carry no words, until a push brings them near: nobody could read them. */
const WORDS = 2;

const same = (a: RoadBox, b: RoadBox): boolean =>
  a.look === b.look &&
  a.past === b.past &&
  a.colour === b.colour &&
  Math.abs(a.x - b.x) + Math.abs(a.width - b.width) + Math.abs(a.y - b.y) + Math.abs(a.height - b.height) < 1 &&
  a.lines.map((line) => line.text).join() === b.lines.map((line) => line.text).join();

/** How far two tiles lie apart; one of another day is no neighbour. */
const apart = (a: RoadBox, b: RoadBox): number => {
  const middle = (box: RoadBox) => [box.x + box.width / 2, box.y + box.height / 2] as const;
  const [ax, ay] = middle(a);
  const [bx, by] = middle(b);
  return Math.abs(ax - bx) > 40 ? Number.POSITIVE_INFINITY : Math.abs(ax - bx) + Math.abs(ay - by);
};

/** What the tile that stands here before shows, by the course first and by the place then. */
function takeBefore(box: RoadBox, left: RoadBox[]): RoadBox | null {
  const own = left.findIndex((one) => one.of === box.of);
  const near = left.map((one) => apart(one, box));
  const least = Math.min(...near);
  const at = own >= 0 ? own : least < 130 ? near.indexOf(least) : -1;
  return at < 0 ? null : (left.splice(at, 1)[0] ?? null);
}

/**
 * The tiles of a week, and what becomes of those that lay there before (`was`): the same tile stays, another one is the back of the
 * tile that turns over there, and what has no place any more goes.
 */
export function blocksOf(
  week: RoadWeek,
  was: readonly RoadBox[] | null,
  when: Moment,
  face: (boxes: readonly RoadBox[], words: boolean | "near", height: number) => Face,
  { height, was: before, column, lettered }: { height: number; was: number; column: number; lettered: number },
): Block[] {
  const near = Math.abs(week.index) < ONE_BY_ONE;
  const words = week.index < WORDS || (week.index < lettered && "near");
  // From far to near, so what stands nearer is drawn over what stands behind it.
  const order = [...week.boxes].sort((a, b) => a.y - b.y || a.x - b.x);
  const now = (box: RoadBox) => face([box], words, height);
  const old = (box: RoadBox) => face([box], week.index < WORDS, before);
  if (!near) {
    const first = order[0] ?? was?.[0];
    if (!first) return [];
    const stood = was?.length ? face(was, false, before) : null;
    const next = order.length > 0 ? face(order, words, height) : null;
    if (!stood)
      return next ? [{ first: next, second: null, x: 0, comes: when(first, week.index, "come"), turns: NEVER }] : [];
    const stays = was?.length === order.length && order.every((box, i) => same(box, was[i] ?? box));
    return [
      { first: stood, second: next, x: 0, comes: STANDS, turns: stays ? NEVER : when(first, week.index, "turn") },
    ];
  }
  // Whose place is the same comes first, so that no other tile takes it.
  const left = [...(was ?? [])];
  /** The tiles that lie there already: as they are now, or as they were planned, with what is new this time still to come. */
  const kept = new Map<RoadBox, "now" | "planned">();
  const keep = (box: RoadBox, as: "now" | "planned", like: RoadBox | undefined) => {
    const at = like && !kept.has(box) ? left.findIndex((one) => same(one, like)) : -1;
    if (at < 0) return;
    left.splice(at, 1);
    kept.set(box, as);
  };
  for (const box of order) keep(box, "now", box);
  for (const box of order) keep(box, "planned", box.planned);
  type Placed = Block & { y: number };
  const blocks = order.map((box): Placed => {
    const at = { x: box.x / column, y: box.y };
    const time = (change: Change) => when(box, week.index, change);
    const { planned } = box;
    if (kept.has(box))
      return planned && kept.get(box) === "planned"
        ? { ...at, first: now(planned), second: now(box), comes: STANDS, turns: time("news") }
        : { ...at, first: now(box), second: null, comes: STANDS, turns: NEVER };
    const stood = was && takeBefore(box, left);
    if (stood) return { ...at, first: old(stood), second: now(box), comes: STANDS, turns: time("turn") };
    return planned
      ? { ...at, first: now(planned), second: now(box), comes: time("come"), turns: time("news") }
      : { ...at, first: now(box), second: null, comes: time("come"), turns: NEVER };
  });
  const gone = left.map((box): Placed => ({
    ...{ x: box.x / column, y: box.y, first: old(box), second: null },
    ...{ comes: STANDS, turns: when(box, week.index, "go") },
  }));
  return [...blocks, ...gone].sort((a, b) => a.y - b.y || a.x - b.x);
}
