import { describe, expect, it } from "vitest";
import type { TimedItem } from "./dayItems";
import { columnPieces, crowdHolds } from "./weekCrowds";

const item = (key: string, start: number, end: number): TimedItem => ({
  key,
  day: "2026-11-19",
  start,
  end,
  times: "",
  title: key,
  short: key,
  word: "",
  place: null,
  room: null,
  group: null,
  states: [],
  struck: false,
  kind: "lecture",
  unsure: false,
});

describe("crowdHolds", () => {
  it("names each only where each has a whole line", () => {
    expect(crowdHolds(3, 37, 16)).toBe(false);
    expect(crowdHolds(3, 60, 16)).toBe(true);
  });
});

describe("columnPieces", () => {
  it("sets two at once side by side where the column holds two", () => {
    const pieces = columnPieces([item("a", 600, 720), item("b", 615, 765)], 2);
    expect(pieces.map((piece) => piece.kind === "one" && [piece.item.key, piece.lane, piece.lanes])).toEqual([
      ["a", 0, 2],
      ["b", 1, 2],
    ]);
  });

  it("lists three at once in one box over their whole time, and keeps every one of them", () => {
    const pieces = columnPieces(
      [item("a", 600, 700), item("b", 600, 720), item("c", 615, 705), item("d", 840, 930)],
      2,
    );
    expect(pieces).toHaveLength(2);
    expect(pieces[0]).toMatchObject({ kind: "many", start: 600, end: 720 });
    expect(pieces[0]?.kind === "many" && pieces[0].items.map((one) => one.key)).toEqual(["a", "b", "c"]);
    expect(pieces[1]).toMatchObject({ kind: "one", item: { key: "d" }, lanes: 1 });
  });

  it("two crowds of a day are two boxes", () => {
    const crowd = (at: number) => ["a", "b", "c"].map((key) => item(`${key}${at}`, at, at + 90));
    expect(columnPieces([...crowd(480), ...crowd(600)], 2).map((piece) => piece.kind)).toEqual(["many", "many"]);
  });
});

it("a block drawn past its end stands beside the next, and a crowd still ends when its last does", () => {
  const drawn = (one: TimedItem) => Math.max(one.end, one.start + 30);
  const lanes = (items: TimedItem[], most: number) => columnPieces(items, most, drawn);
  const quarters = [item("a", 600, 615), item("b", 615, 630)];
  expect(columnPieces(quarters, 2)[1]).toMatchObject({ lanes: 1 });
  expect(lanes(quarters, 2)[1]).toMatchObject({ item: { key: "b" }, lane: 1, lanes: 2 });
  expect(lanes(quarters, 1)).toMatchObject([{ kind: "many", start: 600, end: 630 }]);
});
