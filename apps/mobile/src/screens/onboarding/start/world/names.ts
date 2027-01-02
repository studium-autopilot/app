import { PER_UNIT } from "./camera";

/** The programmes lie on the ground as wide keys, the first at the far end: a page that is read from the top. */
export const ROW_DEEP = 0.8;
export const ROW_PITCH = 0.9;
/** The room a faculty's name takes on the ground before its first programme. */
const LABEL_ROOM = 0.56;
/** The air over a list that begins with a programme. */
const HEAD_ROOM = 0.34;
/** Where a row's text begins and ends, in hundredths. */
const PAD = 20;

/** What a row says, as the page of programmes gives it. */
export type NameItem =
  | { key: string; kind: "name"; name: string; degree: string | null; meta: string | null }
  | { key: string; kind: "label" | "missing"; name: string };

interface NameLine {
  text: string;
  x: number;
  /** The baseline over the key's near edge. */
  y: number;
  font: "large" | "small" | "fine" | "degree" | "meta" | "label";
}

export interface NameRow {
  key: string;
  kind: NameItem["kind"];
  /** Its place among the keys, from the far end; a faculty's name lies between them. */
  rank: number;
  lines: readonly NameLine[];
  /** Its near edge and how much of it stands (0 to 1), before the last change of the list and after it. */
  from: { y: number; there: number };
  to: { y: number; there: number };
}

export interface NameList {
  rows: readonly NameRow[];
  /** The rank that is this week's row while the keys come together or part. */
  anchor: number;
  /** The road beside which column the list lies. */
  x: number;
  /** The row whose name is flying as the next page's title. */
  taken: string | null;
}

/** Widths of text on the ground, in hundredths of a unit. */
export interface Measure {
  large: (text: string) => number;
  small: (text: string) => number;
  fine: (text: string) => number;
  degree: (text: string) => number;
  meta: (text: string) => number;
}

/** The words on this many lines, as even as they allow, so that no word stands alone. */
function evenly(text: string, count: number, of: (text: string) => number): string[] {
  const words = text.split(/(?<=[ /-])/);
  if (count === 1 || words.length < count) return [text];
  let best: string[] = [text];
  let least = Number.POSITIVE_INFINITY;
  for (let i = 1; i <= words.length - count + 1; i++) {
    const lines = [words.slice(0, i).join("").trim(), ...evenly(words.slice(i).join(""), count - 1, of)];
    const longest = Math.max(...lines.map(of));
    if (longest < least) {
      least = longest;
      best = lines;
    }
  }
  return best;
}

/** From the largest to the smallest: the first way a name fits its key. */
const WAYS = [
  { font: "large", lines: 1, drop: 11, apart: 0 },
  { font: "small", lines: 1, drop: 9, apart: 0 },
  { font: "small", lines: 2, drop: 9, apart: 31 },
  { font: "fine", lines: 2, drop: 7, apart: 25 },
  { font: "fine", lines: 3, drop: 7, apart: 23 },
] as const;
/** The same with a line about it under the name. */
const TOLD = [
  { font: "small", lines: 1, drop: -2, apart: 0 },
  { font: "fine", lines: 2, drop: -5, apart: 23 },
] as const;
type Way = (typeof WAYS | typeof TOLD)[number];

function linesOf(item: NameItem, measure: Measure): NameLine[] {
  const deep = ROW_DEEP * PER_UNIT;
  if (item.kind === "label") return [{ text: item.name, x: 4, y: 16, font: "label" }];
  if (item.kind !== "name") return [{ text: item.name, x: PAD, y: deep / 2 - 9, font: "small" }];
  const { degree } = item;
  const taken = degree ? measure.degree(degree) + 18 : 0;
  const whole = 5 * PER_UNIT - 2 * PAD;
  // What it is called today: the name alone, where "(Bachelor)" after it would run over the key.
  const meta = item.meta && measure.meta(item.meta) > whole ? item.meta.replace(/ \([^)]*\)$/, "") : item.meta;
  const fits = (way: Way) => {
    const lines = evenly(item.name, way.lines, measure[way.font]);
    return {
      way,
      lines,
      fit: lines.length === way.lines && Math.max(...lines.map(measure[way.font])) <= whole - taken,
    };
  };
  const tried = (meta ? TOLD : WAYS).map(fits);
  const { way, lines } = tried.find((one) => one.fit) ?? tried[tried.length - 1] ?? fits(WAYS[4]);
  const out: NameLine[] = lines.map((text, i) => ({
    text,
    x: PAD,
    y: deep / 2 - way.drop + ((lines.length - 1) / 2 - i) * way.apart,
    font: way.font,
  }));
  if (meta) out.push({ text: meta, x: PAD, y: lines.length > 1 ? 11 : 16, font: "meta" });
  // Beside the name, over what is said under it.
  const beside = meta ? deep / 2 - way.drop - (lines.length > 1 ? 2 : 0) : deep / 2 - 9;
  if (degree) out.push({ text: degree, x: 5 * PER_UNIT - PAD - measure.degree(degree), y: beside, font: "degree" });
  return out;
}

/** Where a row is now, on its way from its last place to its next; `moved` runs from 0 to 1. */
export function placeOf(row: NameRow, moved: number): { y: number; there: number } {
  "worklet";
  const { from, to } = row;
  // What goes makes room before the others close up, and what comes waits for them.
  const t = to.there < from.there ? moved * 2.8 : (moved - 0.16) / 0.5;
  const there = from.there + (to.there - from.there) * Math.max(0, Math.min(1, t));
  return { y: from.y + (to.y - from.y) * moved, there: from.there === to.there ? to.there : there };
}

/**
 * The list laid on the ground. Rows that stood there before move to their new place, those no longer asked for sink where they
 * are, new ones come up at theirs. `anchor` is the row that lies where this week does.
 */
export function layNames(
  items: readonly NameItem[],
  measure: Measure,
  anchor: number,
  before: { list: NameList; moved: number } | null,
): NameList {
  const old = new Map((before?.list.rows ?? []).map((row) => [row.key, row]));
  const rows: NameRow[] = [];
  let y = anchor * ROW_PITCH;
  let rank = 0;
  for (const item of items) {
    const between = item.kind === "label";
    // The first faculty's name stands at the top of the page: the rows begin under it.
    if (between) y -= LABEL_ROOM;
    const place = between ? y + ROW_PITCH : y;
    const known = old.get(item.key);
    const now = known && before ? placeOf(known, before.moved) : { y: place, there: 0 };
    old.delete(item.key);
    rows.push({
      key: item.key,
      kind: item.kind,
      rank: between ? -1 : rank,
      lines: known?.lines ?? linesOf(item, measure),
      from: before ? (now.there < 0.05 ? { y: place, there: 0 } : now) : { y: place, there: 1 },
      to: { y: place, there: 1 },
    });
    if (!between) {
      rank += 1;
      y -= ROW_PITCH;
    }
  }
  if (before)
    for (const row of old.values()) {
      const now = placeOf(row, before.moved);
      if (now.there > 0.05) rows.push({ ...row, rank: -1, from: now, to: { y: now.y, there: 0 } });
    }
  // From far to near, so what stands nearer is drawn over what stands behind it.
  rows.sort((a, b) => b.to.y - a.to.y);
  return { rows, anchor, x: before?.list.x ?? 0, taken: null };
}

/** The same list with another row as this week's: what lay at that row lies at 0 now. Returns how far everything has moved. */
export function anchored(list: NameList, key: string): { list: NameList; by: number } {
  const row = list.rows.find((one) => one.key === key);
  if (!row) return { list, by: 0 };
  const by = row.to.y;
  return {
    by,
    list: {
      ...list,
      anchor: row.rank,
      taken: key,
      rows: list.rows.map((one) => ({
        ...one,
        from: { ...one.from, y: one.from.y - by },
        to: { ...one.to, y: one.to.y - by },
      })),
    },
  };
}

/** The far and the near end of the list. */
export function reach(list: NameList): { far: number; near: number } {
  const standing = list.rows.filter((row) => row.to.there > 0);
  const top = standing[0];
  const last = standing[standing.length - 1];
  return {
    far: top ? top.to.y + (top.kind === "label" ? LABEL_ROOM : ROW_DEEP + HEAD_ROOM) : 0,
    near: last ? last.to.y : 0,
  };
}
