import { describe, expect, it } from "vitest";
import { nameAll, square, type Box, type NameScene } from "./journeyNames";

/** A straight path at y = 100 from x = 0 to 400, its distance the x. */
const TRACK = { points: [{ x: 0, y: 100, d: 0 }, { x: 400, y: 100, d: 400 }], stops: [0, 400], length: 400 };

describe("a diamond's name", () => {
  it("moves its diamond on 8 pt at a time until the name fits, its square going with it", () => {
    // Above and below the path taken; at the path's height only the place right of the diamond, and that only from x = 124 on
    // (a 1 pt line at the name's top edge, clear of the diamond's square).
    const diamond = { key: "application", at: 100, x: 100, y: 100, label: "Bewerbung" };
    const occupied: Box[] = [
      { left: 0, top: 0, width: 400, height: 91 },
      { left: 0, top: 109, width: 400, height: 91 },
      { left: 125, top: 92, width: 8, height: 1 },
      { left: 0, top: 92, width: 95, height: 1 },
      square(diamond, 7),
    ];
    const scene: NameScene = {
      mode: "snake",
      track: TRACK,
      width: 400,
      height: 200,
      scale: 1,
      diamonds: [diamond],
      roomOf: new Map([["application", 140]]),
      texts: [],
      course: [],
      head: [],
      firstRow: 0,
    };
    const [named] = nameAll(scene, occupied, null);
    // The square left at the try before blocked every second try: the name stood at 132.
    expect(named?.at).toBe(124);
    expect(named?.label?.left).toBe(134);
    expect(occupied.filter((b) => b.width === 14 && b.height === 14)).toEqual([square({ x: 124, y: 100 }, 7)]);
  });
});
