import { describe, expect, it } from "vitest";
import { examRowTap, examRowView, toggled, withOpen, followRow } from "./examRowTap";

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

describe("an open row of a registered exam, ticked and unticked", () => {
  // Abhaken makes a registered exam one written without a result ("Note eintragen"); Erledigt takes that back.
  const before = examRowView({ gradeDue: false, onPage: true, open: true });
  const ticked = examRowView({ gradeDue: true, onPage: true, open: true });
  const unticked = examRowView({ gradeDue: false, onPage: true, open: true });

  it("keeps its details, with the switch to take the tick back, and its disclosure", () => {
    for (const view of [before, ticked, unticked])
      expect(view).toEqual({ details: true, disclosure: true, tap: "close" });
  });

  it("once closed after the tick, leads to the grade and drops the disclosure", () => {
    expect(examRowView({ gradeDue: true, onPage: true, open: false })).toEqual({
      details: false,
      disclosure: false,
      tap: "grade",
    });
  });

  it("never opens in place on Heute", () => {
    expect(examRowView({ gradeDue: false, onPage: false, open: true })).toEqual({
      details: false,
      disclosure: false,
      tap: "link",
    });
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

describe("followRow", () => {
  it("follows the row a link named while the page above it settles, then leaves the page alone", () => {
    const first = followRow({ id: "e1", until: null }, "e1", 500);
    expect(first).toEqual({ id: "e1", until: 1_500 });
    // The timeline above grew: the page scrolls again, for as long as it was given at first.
    expect(followRow(first, "e1", 700)).toEqual(first);
    expect(followRow(first, "e1", 1_600)).toBeNull();
  });

  it("scrolls to no other row, and to none once the student moved the page", () => {
    expect(followRow({ id: "e1", until: null }, "e2", 500)).toBeNull();
    expect(followRow(null, "e1", 500)).toBeNull();
  });
});
