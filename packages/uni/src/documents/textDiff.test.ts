import { describe, expect, it } from "vitest";
import type { PageBlock } from "../ilias/coursePage";
import { diffPages, diffText, pageUnits, samePage } from "./textDiff";

const p = (...lines: (string | null)[]): PageBlock => ({ kind: "paragraph", lines });
const h = (text: string): PageBlock => ({ kind: "heading", level: 2, lines: [text] });
const table = (...rows: string[][]): PageBlock => ({ kind: "table", rows: rows.map((row) => row.map((cell) => [cell])) });

const PAGE: PageBlock[] = [
  h("Organisation"),
  p("Die Vorlesung findet montags um 10:15 im Hörsaal 9 statt."),
  { kind: "list", items: [["Blatt 1 am 20.10."], ["Blatt 2 am 27.10."]] },
  h("Klausur"),
  p("Die Klausur ist am 03.02.2027.", "Hilfsmittel: keine."),
  { kind: "box", blocks: [table(["Woche", "Thema"], ["1", "Vektoren"], ["2", "Matrizen"])] },
];

describe("pageUnits", () => {
  it("reads headings, paragraphs, list items and table rows in order, each under its heading", () => {
    expect(pageUnits(PAGE).map((unit) => [unit.kind, unit.section, unit.parts.join(" | "), unit.head.join(" | ")])).toEqual([
      ["heading", 0, "Organisation", ""],
      ["paragraph", 0, "Die Vorlesung findet montags um 10:15 im Hörsaal 9 statt.", ""],
      ["item", 0, "Blatt 1 am 20.10.", ""],
      ["item", 0, "Blatt 2 am 27.10.", ""],
      ["heading", 1, "Klausur", ""],
      ["paragraph", 1, "Die Klausur ist am 03.02.2027. Hilfsmittel: keine.", ""],
      ["row", 1, "Woche | Thema", ""],
      ["row", 1, "1 | Vektoren", "Woche | Thema"],
      ["row", 1, "2 | Matrizen", "Woche | Thema"],
    ]);
  });

  it("leaves out a cut-out password line and empty units", () => {
    expect(pageUnits([p("Zugang:", null), p(""), { kind: "list", items: [[null]] }]).map((unit) => unit.parts)).toEqual([["Zugang:"]]);
  });
});

describe("samePage", () => {
  it("ignores line breaks and spaces, not words", () => {
    expect(samePage([p("Die Klausur", "ist am 03.02.")], [p("Die  Klausur ist am 03.02.")])).toBe(true);
    expect(samePage([p("Die Klausur ist am 03.02.")], [p("Die Klausur ist am 04.02.")])).toBe(false);
    expect(samePage([], [])).toBe(true);
  });
});

describe("diffText", () => {
  it("marks the new words and keeps the old ones as removed where they stood", () => {
    expect(diffText("Die Übung am 18.11. findet statt.", "Die Übung am 18.11. entfällt.")).toEqual([
      { text: "Die Übung am 18.11.", mark: "same" },
      { text: "findet statt.", mark: "removed" },
      { text: "entfällt.", mark: "added" },
    ]);
    expect(diffText("", "Neuer Hinweis")).toEqual([{ text: "Neuer Hinweis", mark: "added" }]);
    expect(diffText("Alter Hinweis", "")).toEqual([{ text: "Alter Hinweis", mark: "removed" }]);
  });
});

describe("diffPages", () => {
  it("finds an edited paragraph and marks only its changed words", () => {
    const after = PAGE.map((block, index) => (index === 1 ? p("Die Vorlesung findet montags um 10:15 im Hörsaal 21 statt.") : block));
    expect(diffPages(PAGE, after)).toEqual([{
      change: "changed", kind: "paragraph", section: 0, head: [],
      parts: [[
        { text: "Die Vorlesung findet montags um 10:15 im Hörsaal", mark: "same" }, { text: "9", mark: "removed" },
        { text: "21", mark: "added" }, { text: "statt.", mark: "same" },
      ]],
    }]);
  });

  it("finds an added list item, a removed paragraph and an edited table cell, each in its place", () => {
    const after: PageBlock[] = [
      h("Organisation"),
      { kind: "list", items: [["Blatt 1 am 20.10."], ["Blatt 2 am 27.10."], ["Blatt 3 am 03.11."]] },
      h("Klausur"),
      p("Die Klausur ist am 03.02.2027.", "Hilfsmittel: keine."),
      { kind: "box", blocks: [table(["Woche", "Thema"], ["1", "Vektoren"], ["2", "Matrizen und Determinanten"])] },
    ];
    expect(diffPages(PAGE, after).map((change) => [change.change, change.kind, change.section, change.parts.map((part) => part.map((run) => `${run.mark}:${run.text}`))])).toEqual([
      ["removed", "paragraph", 0, [["removed:Die Vorlesung findet montags um 10:15 im Hörsaal 9 statt."]]],
      ["added", "item", 0, [["added:Blatt 3 am 03.11."]]],
      ["changed", "row", 1, [["same:2"], ["same:Matrizen", "added:und Determinanten"]]],
    ]);
    expect(diffPages(PAGE, after)[2]?.head).toEqual(["Woche", "Thema"]);
  });

  it("keeps a rewritten paragraph apart from the old one when they share little", () => {
    expect(diffPages([p("Sprechstunde nach Vereinbarung.")], [p("Die Tutorien beginnen in der zweiten Woche.")]).map((change) => change.change)).toEqual([
      "removed", "added",
    ]);
  });

  it("finds nothing in an unchanged page and everything in a new one", () => {
    expect(diffPages(PAGE, PAGE)).toEqual([]);
    expect(diffPages([], [p("Erster Hinweis")])).toEqual([
      { change: "added", kind: "paragraph", section: 0, head: [], parts: [[{ text: "Erster Hinweis", mark: "added" }]] },
    ]);
  });

  it("names the section of the new text a change stands in, a removal where it stood", () => {
    const before = [p("Ablauf:"), p("Montags 10 Uhr."), p("Klausur:"), p("Am 03.02."), p("Ohne Hilfsmittel.")];
    const after = [p("Ablauf:"), p("Montags 10 Uhr."), p("Neu: Fragestunde am 01.02."), p("Klausur:"), p("Am 04.02.")];
    expect(diffPages(before, after).map((change) => [change.change, change.section])).toEqual([["added", 0], ["removed", 1], ["changed", 1]]);
  });

  it("compares a row whose cells were merged as one text", () => {
    const before = [table(["Woche", "Datum", "Thema"], ["6", "16.11.", "Integrale"])];
    const after = [table(["Woche", "Datum", "Thema"], ["6 (16.11.)", "Integrale"])];
    const [change] = diffPages(before, after);
    expect(change?.change).toBe("changed");
    expect(change?.head).toEqual([]);
    expect(change?.parts).toHaveLength(1);
  });
});
