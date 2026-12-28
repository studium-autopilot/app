import { describe, expect, it } from "vitest";
import type { Note } from "./cards";
import { ankiFile, deckFile, quizletText } from "./exportCards";
import { planImport } from "./importMerge";
import { parseTsv } from "./parseTsv";

const note = (id: string, kind: Note["kind"], front: string, back: string, chapter: string | null = null) => ({
  ...{ id, kind, front, back, chapter },
});
const NOTES = [
  note("k000001", "basic", 'Was heißt "Soll"?', "die linke Seite\n\nund **nicht** das Ziel", "Kapitel 1"),
  note("k000002", "reversed", "Aktiva", "Mittelverwendung links"),
  note(
    "k000003",
    "cloze",
    "Es gilt $\\frac{{{c1::a}}}{b} < 1$ für {{c2::alle::wie viele?}} b.",
    "Zusatz & mehr",
    "Kapitel 2",
  ),
  note("k000004", "basic", "Wie schreibt Anki eine Lücke?", "{{c1::so}}"),
  note("k000005", "basic", "#separator:comma", "$$x^2$$"),
];

describe("a deck for someone else", () => {
  it("comes back from the app's own file as it was, and a second time changes nothing", () => {
    const { notes, warnings } = parseTsv(deckFile("Rechnungswesen: Teil 1", NOTES));
    expect(warnings).toEqual([]);
    expect(notes.map(({ id, kind, front, back, chapter }) => ({ id, kind, front, back, chapter }))).toEqual(NOTES);
    const newId = () => "k9zzzzz";
    const first = planImport([], notes, newId);
    expect(first.add.map((n) => n.id)).toEqual(NOTES.map((n) => n.id));
    expect(planImport(first.add, notes, newId)).toEqual({ add: [], update: [], unchanged: NOTES.length });
  });

  it("gives Anki one plain row per card, formulas as MathJax", () => {
    const rows = ankiFile("REWE", NOTES).trimEnd().split("\n");
    expect(rows.slice(0, 4)).toEqual(["#separator:tab", "#html:true", "#guid column:1", "#deck column:2"]);
    expect(rows).toHaveLength(4 + 7);
    expect(rows[4]).toBe(
      '"k000001"\t"REWE::Kapitel 1"\t"Was heißt ""Soll""?"\t"die linke Seite<br><br>und <b>nicht</b> das Ziel"',
    );
    expect(rows[6]).toBe('"k000002-r"\t"REWE"\t"Mittelverwendung links"\t"Aktiva"');
    expect(rows[7]).toBe(
      '"k000003-c1"\t"REWE::Kapitel 2"\t"Es gilt \\(\\frac{[…]}{b} &lt; 1\\) für alle b."\t"Es gilt \\(\\frac{a}{b} &lt; 1\\) für alle b.<br>Zusatz &amp; mehr"',
    );
    expect(rows[8]).toContain("für [wie viele?] b.");
    expect(rows[10]).toContain('"\\[x^2\\]"');
  });

  it("gives Quizlet one line per card, formulas readable, a reversed note once", () => {
    const lines = quizletText(NOTES).split("\n");
    expect(lines).toHaveLength(6);
    expect(lines[0]).toBe('Was heißt "Soll"?\tdie linke Seite / und nicht das Ziel');
    expect(lines[1]).toBe("Aktiva\tMittelverwendung links");
    expect(lines[2]).toBe("Es gilt […]/b < 1 für alle b.\tEs gilt a/b < 1 für alle b. / Zusatz & mehr");
  });
});
