import { describe, expect, it } from "vitest";
import { cardFace, cardsOfNote } from "./cards";
import { clozePlain, clozeSegments } from "./cloze";
import { parseCardText } from "./parseText";

const summary = (text: string) => parseCardText(text).notes.map((n) => [n.kind, n.front, n.back, n.id, n.chapter]);
const warnings = (text: string) => parseCardText(text).warnings.map((w) => `${w.code}@${w.line}`);

describe("card text parser and cloze", () => {
  it("parses basic, reversed, multi-line ?, cloze, headings and skips front matter and code", () => {
    const text = [
      "---",
      "code: X100",
      "---",
      "",
      "```",
      "In code :: no card",
      "```",
      "",
      "## Ch 1",
      "Q1 :: A1 ^k000001",
      "- Term ::: Def ^k000002",
      "",
      "Long Q",
      "?",
      "Answer ^k000003",
      "",
      "## Ch 2",
      "The {{c1::cost}} of {{c2::unit::hint}}. ^k000004",
      "",
      "Just a paragraph.",
    ].join("\n");
    expect(summary(text)).toEqual([
      ["basic", "Q1", "A1", "k000001", "Ch 1"],
      ["reversed", "Term", "Def", "k000002", "Ch 1"],
      ["basic", "Long Q", "Answer", "k000003", "Ch 1"],
      ["cloze", "The {{c1::cost}} of {{c2::unit::hint}}.", "", "k000004", "Ch 2"],
    ]);
    expect(warnings(text)).toEqual(["ignoredText@20"]);
  });

  it("ignores :: inside words/code/formulas, strips invisible chars, and reports malformed lines", () => {
    expect(summary("What is std::vector? :: A dynamic array")).toEqual([
      ["basic", "What is std::vector?", "A dynamic array", null, null],
    ]);
    expect(summary("Fr\u200Bage :: Ant\u202Ewort")).toEqual([["basic", "Frage", "Antwort", null, null]]);
    expect(warnings(":: missing front")).toEqual(["emptySide@1"]);
    expect(warnings("A :: B\n\n```\nunclosed :: x")).toEqual(["unclosedFence@3"]);
    expect(parseCardText("A :: B ^k000001\n\nC :: D ^k000001").warnings).toEqual([{ code: "duplicateId", line: 3 }]);
  });

  it("derives card ids, faces, and cloze segments", () => {
    expect(cardsOfNote({ id: "k1", kind: "reversed", front: "A" }).map((c) => c.id)).toEqual(["k1", "k1-r"]);
    expect(cardsOfNote({ id: "k1", kind: "cloze", front: "{{c2::b}} {{c1::a}}" }).map((c) => c.id)).toEqual([
      "k1-c1",
      "k1-c2",
    ]);
    expect(cardFace({ kind: "reversed", front: "C", back: "D" }, 1)).toEqual({
      kind: "text",
      prompt: "D",
      answer: "C",
    });
    expect(clozeSegments("The {{c1::Paris::city}}.", 1)).toEqual([
      { kind: "text", text: "The " },
      { kind: "gap", number: 1, text: "Paris", hint: "city", active: true },
      { kind: "text", text: "." },
    ]);
    expect(clozePlain("A {{c1::gap::hint}}")).toBe("A gap");
  });

  it("keeps a card whose sides hold dollar prices, and a :: inside a formula", () => {
    expect(summary("Preis in $ :: 5 $")).toEqual([["basic", "Preis in $", "5 $", null, null]]);
    expect(summary("Preis 5 $ und \\(a :: b\\) :: Antwort")).toEqual([
      ["basic", "Preis 5 $ und \\(a :: b\\)", "Antwort", null, null],
    ]);
    expect(summary("Abbildung $f :: A$ :: eine Funktion")).toEqual([
      ["basic", "Abbildung $f :: A$", "eine Funktion", null, null],
    ]);
    expect(summary("`code`$f :: A$ :: eine Funktion")).toEqual([
      ["basic", "`code`$f :: A$", "eine Funktion", null, null],
    ]);
  });

  it("keeps nested braces of a formula inside its gap", () => {
    const text = "Es gilt {{c1::$e^{x_{1}}$::Potenz}} und {{c2::b}}";
    expect(clozeSegments(text, 1)[1]).toMatchObject({ text: "$e^{x_{1}}$", hint: "Potenz" });
    expect(clozePlain(text)).toBe("Es gilt $e^{x_{1}}$ und b");
    // A brace that never closes is text: the gap ends as before.
    expect(clozePlain("{{c1::Menge {a}} und {{c2::b}}")).toBe("Menge {a und b");
    expect(clozePlain("\\frac{{{c1::a}}}{b}")).toBe("\\frac{a}{b}");
  });
});
