import { describe, expect, it } from "vitest";
import { heightMotion, shownPanelHeight } from "./panelHeight";

describe("heightMotion", () => {
  const rest = { target: 400, moving: false };

  it("moves to a new height where it animates", () => {
    expect(heightMotion(rest, 664, true)).toEqual({ target: 664, moving: true });
  });

  it("takes a new height at once without animating, in the frame that asks for it (Reduce Motion)", () => {
    expect(heightMotion(rest, 664, false)).toEqual({ target: 664, moving: false });
  });

  it("changes nothing for the same height, so a render sees nothing moved", () => {
    expect(heightMotion(rest, 400, true)).toBe(rest);
    expect(heightMotion(rest, 400, false)).toBe(rest);
    const moving = { target: 664, moving: true };
    expect(heightMotion(moving, 664, true)).toBe(moving);
  });

  it("turns to a new height while it moves (the rows as drawn after the estimate)", () => {
    expect(heightMotion({ target: 664, moving: true }, 671, true)).toEqual({ target: 671, moving: true });
  });

  it("waits for the list as drawn to hold the new rows before it moves", () => {
    expect(heightMotion(rest, 664, true, false)).toBe(rest);
    expect(heightMotion(rest, 664, true, true)).toEqual({ target: 664, moving: true });
  });

  it("shows the height it stands at while it waits, never the new one ahead of the rows (14.12.)", () => {
    const moving = "moving value";
    expect(shownPanelHeight(heightMotion(rest, 664, true, false), moving)).toBe(400);
    expect(shownPanelHeight(heightMotion(rest, 664, true, true), moving)).toBe(moving);
    expect(shownPanelHeight(heightMotion(rest, 664, false, false), moving)).toBe(664);
  });

  it("doesn't wait without animating: the new height comes with the rows", () => {
    expect(heightMotion(rest, 664, false, false)).toEqual({ target: 664, moving: false });
  });

  it("stops a move at its target once it may no longer animate", () => {
    expect(heightMotion({ target: 664, moving: true }, 664, false)).toEqual({ target: 664, moving: false });
  });
});
