import { describe, expect, it } from "vitest";
import { capsule, type CapsuleInput } from "./capsule";

const shows = (input: Partial<CapsuleInput>) => capsule({ desktop: false, place: "pages", note: false, running: false, ...input });

describe("the capsule left of ≡", () => {
  it("on iOS: the note over the pages, nothing else, and nothing over a sheet", () => {
    expect(shows({ note: true })).toBe("note");
    expect(shows({ running: true })).toBe(null);
    expect(shows({})).toBe(null);
    expect(shows({ place: "sheet", note: true, running: true })).toBe(null);
    expect(shows({ place: "sheet" })).toBe(null);
  });

  it("in the Windows app over the pages: the note, else Aktualisieren", () => {
    expect(shows({ desktop: true, note: true, running: true })).toBe("note");
    expect(shows({ desktop: true, running: true })).toBe("button");
    expect(shows({ desktop: true })).toBe("button");
  });

  it("in the Windows app over a sheet, where F5 refreshes from a field: the note, or the spinner till it is up, else nothing", () => {
    expect(shows({ desktop: true, place: "sheet", note: true })).toBe("note");
    expect(shows({ desktop: true, place: "sheet", running: true })).toBe("button");
    expect(shows({ desktop: true, place: "sheet" })).toBe(null);
  });
});
