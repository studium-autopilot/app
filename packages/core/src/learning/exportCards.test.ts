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
  note("k000006", "basic", "Was tut\nif ready:\n    send()?", "erst prüfen\n\n\n\tdann senden", "A::B"),
];

describe("a deck for someone else", () => {
  it("comes back from the app's own file as it was, and a second time changes nothing", () => {
    const { notes, warnings } = parseTsv(deckFile(NOTES));
    expect(warnings).toEqual([]);
    expect(notes.map(({ id, kind, front, back, chapter }) => ({ id, kind, front, back, chapter }))).toEqual(NOTES);
    const newId = () => "k9zzzzz";
    const first = planImport([], notes, newId);
    expect(first.add.map((n) => n.id)).toEqual(NOTES.map((n) => n.id));
    expect(planImport(first.add, notes, newId)).toEqual({ add: [], update: [], unchanged: NOTES.length });
  });

  it("keeps question and answer first for an app version that knows no chapters", () => {
    const unknowing = deckFile(NOTES).replace(/^#(?:chapter column|app):.*\n/gm, "");
    expect(parseTsv(unknowing).notes[1]).toMatchObject({ front: "Aktiva", back: "Mittelverwendung links" });
    expect(parseTsv(unknowing).notes[0]).toMatchObject({ front: 'Was heißt "Soll"?', kind: "basic" });
  });

  it("takes a card out of its chapter again, which other files can't mean", () => {
    const held = planImport(
      [],
      parseTsv(deckFile([note("k000001", "basic", "a", "b", "Alt")])).notes,
      () => "k9zzzzz",
    ).add;
    expect(
      planImport(held, parseTsv(deckFile([note("k000001", "basic", "a", "b")])).notes, () => "").update,
    ).toMatchObject([{ id: "k000001", chapter: null }]);
    expect(planImport(held, parseTsv("a\tb").notes, () => "")).toMatchObject({ update: [], unchanged: 1 });
  });

  it("updates an edited card also in a second deck, whose cards got ids of their own", () => {
    const newId = () => "k9zzzzz";
    const elsewhere = (id: string) => id === "k000001";
    const second = planImport(
      [],
      parseTsv(deckFile([note("k000001", "basic", "alt", "b")])).notes,
      newId,
      elsewhere,
    ).add;
    expect(second[0]?.id).toBe("k9zzzzz");
    const edited = parseTsv(deckFile([note("k000001", "basic", "ganz neu gefragt", "b")])).notes;
    expect(planImport(second, edited, newId, elsewhere)).toMatchObject({
      add: [],
      update: [{ id: "k9zzzzz", front: "ganz neu gefragt" }],
    });
  });

  it("gives Anki one plain row per card, formulas as MathJax", () => {
    const rows = ankiFile("REWE", NOTES).trimEnd().split("\n");
    expect(rows.slice(0, 4)).toEqual(["#separator:tab", "#html:true", "#guid column:1", "#deck column:2"]);
    expect(rows).toHaveLength(4 + 8);
    expect(rows[8]).toBe(
      '"k000001"\t"REWE::Kapitel 1"\t"Was heißt ""Soll""?"\t"die linke Seite<br><br>und <b>nicht</b> das Ziel"',
    );
    expect(rows[5]).toBe('"k000002-r"\t"REWE"\t"Mittelverwendung links"\t"Aktiva"');
    expect(rows[9]).toBe(
      '"k000003-c1"\t"REWE::Kapitel 2"\t"Es gilt \\(\\frac{[…]}{b} &lt; 1\\) für alle b."\t"Es gilt \\(\\frac{a}{b} &lt; 1\\) für alle b.<br>Zusatz &amp; mehr"',
    );
    expect(rows[10]).toContain("für [wie viele?] b.");
    expect(rows[7]).toContain('"\\[x^2\\]"');
  });

  it("keeps the indentation of code for Anki, where HTML would drop it", () => {
    const sides = (front: string, back: string) =>
      ankiFile("REWE", [note("k000001", "basic", front, back)])
        .trimEnd()
        .split("\n")[4]
        ?.split("\t")
        .slice(2);
    expect(sides("if ready:\n    send()", "a\n\tb\n c")).toEqual([
      '"if ready:<br>&nbsp;&nbsp;&nbsp; send()"',
      '"a<br>&nbsp;&nbsp;&nbsp; b<br>&nbsp;c"',
    ]);
    expect(sides('`s == "  "`', "a $x$ b")).toEqual(['"<code>s == ""&nbsp; ""</code>"', '"a \\(x\\) b"']);
  });

  it("names the deck itself before its sub-decks, or Anki makes a second one for the cards without a chapter", () => {
    const decks = ankiFile("REWE", NOTES)
      .split("\n")
      .flatMap((row) => /\t"(REWE[^"]*)"\t/.exec(row)?.[1] ?? []);
    expect(decks.lastIndexOf("REWE")).toBeLessThan(decks.findIndex((name) => name !== "REWE"));
    expect(decks).toHaveLength(8);
  });

  it("gives Quizlet one line per card, formulas readable, a reversed note once", () => {
    const lines = quizletText(NOTES).split("\n");
    expect(lines).toHaveLength(7);
    expect(lines[0]).toBe('Was heißt "Soll"?\tdie linke Seite / und nicht das Ziel');
    expect(lines[1]).toBe("Aktiva\tMittelverwendung links");
    expect(lines[2]).toBe("Es gilt […]/b < 1 für alle b.\tEs gilt a/b < 1 für alle b. / Zusatz & mehr");
  });
});
