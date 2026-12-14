import { describe, expect, it } from "vitest";
import { withReports } from "./drawnHeights";

describe("withReports", () => {
  const was = { layout: "300:1", heights: { "/": 44, "/termine": 44 } };

  it("takes a frame's reports together, in one new object", () => {
    expect(withReports(was, "300:1", { B180: 44, "text:B180": 22, B290: 66 })).toEqual({
      layout: "300:1",
      heights: { "/": 44, "/termine": 44, B180: 44, "text:B180": 22, B290: 66 },
    });
  });

  it("changes nothing for heights already known or for nothing drawn, so nothing renders again", () => {
    expect(withReports(was, "300:1", { "/": 44, B180: 0 })).toBe(was);
  });

  it("starts afresh in another layout", () => {
    expect(withReports(was, "320:1.2", { "/": 52 })).toEqual({ layout: "320:1.2", heights: { "/": 52 } });
  });
});
