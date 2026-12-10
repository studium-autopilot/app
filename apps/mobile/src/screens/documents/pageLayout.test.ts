import type { PageBlock, UnitChange } from "@studium-autopilot/uni";
import { describe, expect, it } from "vitest";
import { editSeen, pageLayout } from "./pageLayout";

const p = (text: string): PageBlock => ({ kind: "paragraph", lines: [text] });
const long = (topic: string) => p(`${topic}: ${"Lorem ipsum dolor sit amet, consetetur sadipscing elitr. ".repeat(4)}`);
const edit = (section: number): UnitChange => ({ change: "added", kind: "paragraph", section, head: [], parts: [[{ text: "neu", mark: "added" }]] });

// The S100 course page's shape (11/2026): a lead, then parts titled by a short line ending in a colon, one with the week table.
const PAGE: PageBlock[] = [
  long("Willkommen"),
  p("Ablauf der Vorlesung:"),
  long("Vorlesung"),
  { kind: "table", rows: [[["Woche"], ["Datum"], ["Thema"]], [["1"], ["12.10.2026"], ["Vektoren"]]] },
  p("Ablauf der Übung:"),
  { kind: "list", items: [["Blätter im Ordner Übungen"], ["Tutorien in Präsenz"]] },
  { kind: "box", blocks: [{ kind: "heading", level: 2, lines: ["Raumänderung"] }, p("Ab sofort im Hörsaal 21.")] },
];

describe("pageLayout", () => {
  it("folds a long page into one row per titled section with its first line, the lead open, the title block out of the body", () => {
    const layout = pageLayout(PAGE, []);
    expect(layout.folded).toBe(true);
    expect(layout.sections.map((s) => [s.title, s.preview.slice(0, 20), s.body.length, s.open])).toEqual([
      [null, "Willkommen: Lorem ip", 1, true],
      ["Ablauf der Vorlesung", "Vorlesung: Lorem ips", 2, false],
      ["Ablauf der Übung", "Blätter im Ordner Üb", 1, false],
      ["Raumänderung", "Ab sofort im Hörsaal", 1, false],
    ]);
    expect(layout.sections[3]?.body).toEqual([{ kind: "box", blocks: [p("Ab sofort im Hörsaal 21.")] }]);
  });

  it("keeps a title that holds a link as the first line of its section, not as the row's first line", () => {
    const links = [{ line: 0, start: 0, end: 12, target: { kind: "web" as const, url: "https://lehrbuch.example.org/" } }];
    const book: PageBlock = { kind: "box", blocks: [{ kind: "heading", level: 2, lines: ["Zum Lehrbuch"], links }, p("Kapitel 1–3 vor der Klausur.")] };
    const section = pageLayout([...PAGE, book], []).sections[4];
    expect(section?.title).toBe("Zum Lehrbuch");
    expect(section?.preview).toBe("Kapitel 1–3 vor der Klausur.");
    expect(section?.body).toEqual([{ kind: "box", blocks: [{ kind: "paragraph", lines: ["Zum Lehrbuch"], links }, p("Kapitel 1–3 vor der Klausur.")] }]);
  });

  it("keeps a section with an unseen edit closed, also the lead, and counts the edit seen once each such section was expanded", () => {
    const layout = pageLayout(PAGE, [edit(3), edit(1), edit(3), edit(0)]);
    expect(layout.sections.map((s) => [s.open, s.changes.length])).toEqual([[false, 1], [false, 1], [false, 0], [false, 2]]);
    expect(editSeen(layout, new Set([1, 3]))).toBe(false);
    expect(editSeen(layout, new Set([0, 1, 3]))).toBe(true);
    expect(editSeen(pageLayout(PAGE, []), new Set([0]))).toBe(false);
  });

  it("reads a long page with fewer than two titles in full: there is nothing to fold it by", () => {
    expect(pageLayout([long("Eins"), long("Zwei"), long("Drei")], []).folded).toBe(false);
    expect(pageLayout([long("Eins"), p("Klausur:"), long("Zwei"), long("Drei")], []).sections.every((s) => s.open)).toBe(true);
  });

  it("shows a short page in full", () => {
    const layout = pageLayout([p("Tests"), { kind: "table", rows: [[["Test"], ["Termin"]], [["Zwischentest 1"], ["13.11.2026"]]] }], []);
    expect([layout.folded, layout.sections.map((s) => [s.title, s.open, s.preview])]).toEqual([false, [["Tests", true, "Test · Termin"]]]);
  });
});
