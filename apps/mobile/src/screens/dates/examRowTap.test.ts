import { describe, expect, it } from "vitest";
import { examRowTap, toggled, withOpen } from "./examRowTap";

describe("a tap on an exam row", () => {
  it("keeps an open row's details after Abhaken turns it into one written without a result: the tap closes it", () => {
    // Before the tick: open, nothing due. After it: the same open row, "Note eintragen" due.
    expect(examRowTap({ gradeDue: false, onPage: true, open: true })).toBe("close");
    expect(examRowTap({ gradeDue: true, onPage: true, open: true })).toBe("close");
  });

  it("leads a closed row written without a result to the grade, on Prüfungen and on Heute", () => {
    expect(examRowTap({ gradeDue: true, onPage: true, open: false })).toBe("grade");
    expect(examRowTap({ gradeDue: true, onPage: false, open: false })).toBe("grade");
  });

  it("opens any other row in place on Prüfungen and links to the exam elsewhere", () => {
    expect(examRowTap({ gradeDue: false, onPage: true, open: false })).toBe("toggle");
    expect(examRowTap({ gradeDue: false, onPage: false, open: false })).toBe("link");
  });
});

describe("Prüfungen's open rows", () => {
  it("opens the row a link names, and the next link's row beside it", () => {
    const first = withOpen(new Set(), "central:b180");
    expect([...first]).toEqual(["central:b180"]);
    expect([...withOpen(first, "central:b290")]).toEqual(["central:b180", "central:b290"]);
  });

  it("leaves a row a link names open, unchanged, so it is only scrolled to", () => {
    const open = new Set(["central:b180"]);
    expect(withOpen(open, "central:b180")).toBe(open);
  });

  it("changes only the tapped row", () => {
    const open = new Set(["central:b180", "central:b290"]);
    expect([...toggled(open, "central:b180")]).toEqual(["central:b290"]);
    expect([...toggled(open, "ilias:zwischentest")]).toEqual(["central:b180", "central:b290", "ilias:zwischentest"]);
  });
});
