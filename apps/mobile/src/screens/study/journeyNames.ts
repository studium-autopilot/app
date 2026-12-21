/**
 * The Studienreise's diamonds named (`journeyGeometry` places the path, the stations, the pin and the diamonds themselves): each
 * name in a free place by its diamond, off the path where it can, never over another label. On a wave (an iPad) a name also
 * keeps clear of every other text's line and stands nearer its own diamond than any other, so no two names read as one's two
 * lines ("Variante" over "Bewerbung" at station 3, review o3). Pure numbers.
 */
import { LINE, pointAt, type Point, type Track } from "./journeyTrack";

export interface Box {
  left: number;
  top: number;
  width: number;
  height: number;
}

/** What a label must keep clear of a station: its ring; the selection ring around it may be touched. */
export const RING_CLEAR = 17;
const FONT = 12;
/** Average glyph width of the system font, in em; generous, so an estimate errs towards more room. */
const GLYPH = 0.55;
/**
 * On a wave a name keeps this far above or below another text (a station's name, the pin's pill, another diamond's name) unless
 * they stand `SIDE_GAP` apart side by side: closer, two names read as one diamond's two lines, or as one run corner to corner.
 */
const STACK_GAP = 20;
const SIDE_GAP = 10;
/**
 * On a wave a name keeps this far from every other diamond, and its middle stands at least `OWN_MARGIN` nearer its own diamond
 * than any other, so it reads as that one's.
 */
const OTHER_CLEAR = 16;
const OWN_MARGIN = 8;
/** How far a diamond ahead moves on for a name clear of the others: about two weeks, so it stays near its date. */
const APART_DRIFT = 16;

/**
 * Width of a label in the system font, by kind of character (narrow punctuation and spaces, digits, capitals, wide letters, the
 * rest), with 8 % to spare: close enough that a phone fits three stations to a row, never so tight that two labels touch.
 */
export const textWidth = (text: string, scale: number) => {
  let em = 0;
  for (const c of text)
    em += /[\s.,:;'|!/()\-iljfrt]/.test(c)
      ? 0.3
      : /[0-9]/.test(c)
        ? 0.58
        : /[mwMW]/.test(c)
          ? 0.85
          : /[A-ZÄÖÜ]/.test(c)
            ? 0.68
            : GLYPH;
  return Math.ceil(em * 1.08 * FONT * scale);
};

export const overlaps = (a: Box, b: Box) =>
  a.left < b.left + b.width && b.left < a.left + a.width && a.top < b.top + b.height && b.top < a.top + a.height;

export const square = (p: Point, r: number): Box => ({ left: p.x - r, top: p.y - r, width: 2 * r, height: 2 * r });

/** From a point to the nearest point of a box. */
const reach = (box: Box, p: Point) =>
  Math.hypot(
    Math.max(box.left - p.x, 0, p.x - box.left - box.width),
    Math.max(box.top - p.y, 0, p.y - box.top - box.height),
  );

/** Inside the frame and over nothing in `occupied`. */
export const freeIn = (width: number, height: number, occupied: readonly Box[]) => (box: Box) =>
  box.left >= 0 &&
  box.left + box.width <= width &&
  box.top >= 0 &&
  box.top + box.height <= height &&
  !occupied.some((b) => overlaps(b, box));

export interface NameScene {
  mode: "snake" | "wave";
  track: Track;
  width: number;
  height: number;
  scale: number;
  /** In the order of the path; each with the name it gets. */
  diamonds: readonly (Point & { key: string; at: number; label: string })[];
  /** Where a diamond ahead may move on to when its name finds no place: the end of its semester. */
  roomOf: ReadonlyMap<string, number>;
  /** The stations' and the goal's names. */
  texts: readonly Box[];
  /** The path's course, which a name keeps off where it can: on a wave's slopes a name over or under its diamond lay on the dots. */
  course: readonly Box[];
  /** Around the pin's head, kept for "Du bist hier": a diamond's name there read as the pin's (review o2, 6). */
  head: readonly Box[];
  /** The top row's stations: a snake's names go two lines up only over it. */
  firstRow: number;
}

/** A label reads from its box's left edge, centre or right edge; `leader`: it stands in the lane over the rings, tied by a hairline. */
export type DiamondLabel = Box & { align: "left" | "center" | "right"; leader: boolean };
export type NamedDiamond = Point & { key: string; at: number; label: DiamondLabel | null };

/** Where a diamond's name may stand, nearest first. */
function placesFor(scene: NameScene, d: Point & { key: string; label: string }): Box[] {
  const { scale, width } = scene;
  const w = textWidth(d.label, scale);
  const h = Math.round(LINE * scale);
  const lefts = [Math.max(0, Math.min(width - w, d.x - w / 2)), d.x - 6, d.x + 6 - w];
  const at = (tops: readonly number[], xs: readonly number[]) =>
    tops.flatMap((top) => xs.map((left) => ({ left, top, width: w, height: h })));
  const beside = [
    { left: d.x + 10, top: d.y - h / 2, width: w, height: h },
    { left: d.x - 10 - w, top: d.y - h / 2, width: w, height: h },
  ];
  if (scene.mode === "wave") {
    // Over the diamond, centred or running away from a station, higher over a ring; then under it, a second row lower, tight
    // under it, a full line above; beside it; then all of these sliding sideways in 12 pt steps.
    const tops = [d.y - 10 - h, d.y - 23 - h, d.y + 10, d.y + 23, d.y + 7, d.y - 12 - 2 * h];
    return [
      ...at(tops, lefts),
      ...beside,
      ...at(
        tops,
        [1, 2, 3].flatMap((k) => [d.x - 6 + 12 * k, d.x + 6 - w - 12 * k]),
      ),
    ];
  }
  // A snake's name stays with its diamond: tight over or under it (above the stations' names), centred or running away from a
  // station next to it; beside it on a turn. Where two share a semester's short stretch, in the lane over the row's rings,
  // over its diamond and tied to it by a hairline, running away from the diamond next to it; two lines up only over the first
  // row. Higher over a later row a name stood under the stations' names of the row above and read as theirs (review o2, 6).
  const lane = d.y - RING_CLEAR - 1 - h;
  const neighbour = scene.diamonds
    .filter((o) => o.key !== d.key && Math.abs(o.y - d.y) < 1)
    .sort((a, b) => Math.abs(a.x - d.x) - Math.abs(b.x - d.x))[0];
  const away = neighbour && Math.abs(neighbour.x - d.x) < w ? (neighbour.x < d.x ? d.x - 6 : d.x + 6 - w) : d.x - w / 2;
  // Every place over the diamond with 6 pt of the name on either side of it, nearest the preferred one first.
  const over = Array.from({ length: Math.floor((w - 12) / 4) + 1 }, (_, k) => d.x + 6 - w + 4 * k).sort(
    (a, b) => Math.abs(a - away) - Math.abs(b - away),
  );
  return [
    ...at([d.y - 10 - h, d.y + 7], lefts),
    ...beside,
    ...at([lane, ...(Math.abs(d.y - scene.firstRow) < 1 ? [lane - h - 2] : [])], over),
  ];
}

/**
 * The diamonds' names, each in the first free place off the path (a wave's slopes: else the first free one), added to
 * `occupied`. A diamond still ahead whose name finds no place moves on along its semester in 8 pt steps until it does (two
 * diamonds and today in one month); null where none is free. `apart` (a wave): a name first looks for the nearest place clear
 * of every other text's line (`STACK_GAP`) and of the other diamonds, reading from its own (`OWN_MARGIN`), the diamond ahead
 * moving on for it by `APART_DRIFT` at most, and only then takes the first free one. `pill`: the pin's, placed already.
 */
function nameDiamonds(scene: NameScene, occupied: Box[], pill: Box | null, apart: boolean): NamedDiamond[] {
  const { diamonds, track: t } = scene;
  const freeOf = (boxes: readonly Box[]) => freeIn(scene.width, scene.height, boxes);
  const isFree = (box: Box) => freeOf(occupied)(box) && !scene.head.some((b) => overlaps(b, box));
  const offPath = (box: Box) => isFree(box) && !scene.course.some((c) => overlaps(c, box));
  const texts: Box[] = [...scene.texts, ...(pill ? [pill] : [])];
  const share = (a: Box, b: Box) => Math.min(a.left + a.width, b.left + b.width) - Math.max(a.left, b.left);
  const gapOf = (a: Box, b: Box) => Math.max(a.top - b.top - b.height, b.top - a.top - a.height);
  const unstacked = (box: Box) => texts.every((text) => share(box, text) <= -SIDE_GAP || gapOf(box, text) >= STACK_GAP);
  // Where each diamond stands so far (one still to name at its own spot), and the names given so far.
  const where = new Map(diamonds.map((d) => [d.key, { x: d.x, y: d.y }]));
  const names: Box[] = [];
  const others = (d: { key: string }) => [...where].filter(([key]) => key !== d.key).map(([, p]) => p);
  // A name's middle stands nearer its own diamond than any other, and the name keeps clear of the others.
  const owns = (box: Box, d: Point & { key: string }) => {
    const mid = { x: box.left + box.width / 2, y: box.top + box.height / 2 };
    const own = Math.hypot(mid.x - d.x, mid.y - d.y);
    return others(d).every(
      (p) => reach(box, p) >= OTHER_CLEAR && own + OWN_MARGIN <= Math.hypot(mid.x - p.x, mid.y - p.y),
    );
  };
  const nearestFirst = (places: readonly Box[], d: Point) =>
    places
      .map((b, i) => ({ b, i, far: reach(b, d) }))
      .sort((a, b) => a.far - b.far || a.i - b.i)
      .map((x) => x.b);
  return diamonds.map((spot) => {
    const next = Math.min(...diamonds.filter((o) => o.at > spot.at).map((o) => o.at - 16));
    const room = Math.min(scene.roomOf.get(spot.key) ?? spot.at, next);
    const tries = [
      spot.at,
      ...Array.from({ length: Math.max(0, Math.floor((room - spot.at) / 8)) }, (_, k) => spot.at + 8 * (k + 1)),
    ];
    // The diamond's own square goes with it while it tries a place further on: left behind, it kept the name off the place the
    // diamond had just left (at station 3 "Bewerbung" found no room over its diamond and stood under "Variante", review o4).
    const home = square(spot, 7);
    const own = occupied.findIndex(
      (b) => b.left === home.left && b.top === home.top && b.width === home.width && b.height === home.height,
    );
    for (const pass of apart ? (["apart", "first"] as const) : (["first"] as const)) {
      for (const a of pass === "apart" ? tries.filter((at) => at <= spot.at + APART_DRIFT) : tries) {
        const d = a === spot.at ? spot : { ...spot, at: a, ...pointAt(t, a) };
        if (d !== spot && !freeOf(occupied.filter((b, i) => i !== own && !overlaps(b, home)))(square(d, 7))) continue;
        if (own >= 0) occupied[own] = square(d, 7);
        // A name in the lane keeps its hairline down to the diamond clear as well.
        const leader = (box: Box) => ({
          left: d.x - 1,
          top: box.top + box.height,
          width: 2,
          height: Math.max(0, d.y - 8 - box.top - box.height),
        });
        const lone = (box: Box) => box.top + box.height >= d.y - 12 || isFree(leader(box));
        const places = placesFor(scene, d);
        const box =
          pass === "apart"
            ? names.every((n) => reach(n, d) >= OTHER_CLEAR)
              ? nearestFirst(places, d).find((b) => offPath(b) && lone(b) && unstacked(b) && owns(b, d))
              : undefined
            : (places.find((b) => offPath(b) && lone(b)) ??
              (scene.mode === "wave" ? places.find((b) => isFree(b) && lone(b)) : undefined));
        if (!box) continue;
        occupied.push(box);
        texts.push(box);
        names.push(box);
        where.set(d.key, { x: d.x, y: d.y });
        if (box.top + box.height < d.y - 12) occupied.push(leader(box));
        const align: "left" | "center" | "right" =
          Math.abs(box.left + box.width / 2 - d.x) < 1
            ? "center"
            : box.left > d.x
              ? "left"
              : box.left === d.x - 6
                ? "left"
                : "right";
        return {
          key: d.key,
          at: d.at,
          x: d.x,
          y: d.y,
          label: { ...box, align, leader: box.top + box.height < d.y - 12 },
        };
      }
    }
    if (own >= 0) occupied[own] = home;
    return { key: spot.key, at: spot.at, x: spot.x, y: spot.y, label: null };
  });
}

/**
 * All names, added to `occupied`: on a wave spread apart where that names as many diamonds as the first free places do (one
 * name could take the only place of another's), else in the first free places.
 */
export function nameAll(scene: NameScene, occupied: Box[], pill: Box | null): NamedDiamond[] {
  if (scene.mode !== "wave") return nameDiamonds(scene, occupied, pill, false);
  const spreadBoxes = [...occupied];
  const spread = nameDiamonds(scene, spreadBoxes, pill, true);
  const firstBoxes = [...occupied];
  const first = nameDiamonds(scene, firstBoxes, pill, false);
  const count = (list: readonly NamedDiamond[]) => list.filter((d) => d.label).length;
  const keep = count(spread) >= count(first);
  occupied.splice(0, occupied.length, ...(keep ? spreadBoxes : firstBoxes));
  return keep ? spread : first;
}
