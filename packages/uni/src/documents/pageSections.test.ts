import { describe, expect, it } from "vitest";
import type { PageBlock } from "../ilias/coursePage";
import { pageSections } from "./pageSections";

const p = (...lines: string[]): PageBlock => ({ kind: "paragraph", lines });
const list: PageBlock = { kind: "list", items: [["Blatt 1"], ["Blatt 2"]] };
const table: PageBlock = { kind: "table", rows: [[["Woche"], ["Thema"]], [["1"], ["Vektoren"]]] };
const titles = (blocks: PageBlock[]) => pageSections(blocks).map((section) => [section.title, section.blocks.length]);

describe("pageSections", () => {
  it("starts a section at each heading, the text before it untitled", () => {
    expect(titles([p("Willkommen!"), { kind: "heading", level: 2, lines: ["Klausur"] }, p("Am 03.02."), list])).toEqual([[null, 1], ["Klausur", 3]]);
  });

  it("takes a short line ending in a colon as a title, as on the S100 course page", () => {
    expect(titles([p("Ablauf der Vorlesung:"), p("Montags 10 Uhr."), table, p("Ablauf der Übung:"), list])).toEqual([
      ["Ablauf der Vorlesung", 3], ["Ablauf der Übung", 2],
    ]);
  });

  it("takes a short line without a full stop over a list or table as a title, but not a sentence or a long line", () => {
    expect(titles([p("Tests"), table, p("Bitte beachten!"), list, p("Hinweise"), p("Text.")])).toEqual([["Tests", 6]]);
    expect(titles([p("x".repeat(61) + ":"), list])).toEqual([[null, 2]]);
    expect(titles([p("Zwei", "Zeilen:"), list])).toEqual([[null, 2]]);
  });

  it("makes a box that begins with a heading a section of its own", () => {
    const box: PageBlock = { kind: "box", blocks: [{ kind: "heading", level: 2, lines: ["Zum Lehrbuch"] }, p("Kapitel 1–3.")] };
    expect(titles([p("Einleitung."), box, p("Danach.")])).toEqual([[null, 1], ["Zum Lehrbuch", 2]]);
    expect(pageSections([])).toEqual([]);
  });
});
