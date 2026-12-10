import { describe, expect, it } from "vitest";
import { cardFace, cardsOfNote } from "./cards";
import { clozePlain, clozeSegments } from "./cloze";
import { parseCardText } from "./parseText";
import { findSeparator, splitNoteId } from "./separator";

const summary = (text: string) => parseCardText(text).notes.map((n) => [n.kind, n.front, n.back, n.id, n.chapter]);
const warnings = (text: string) => parseCardText(text).warnings.map((w) => `${w.code}@${w.line}`);

describe("card text", () => {
  it("reads every form; front matter and fenced code are skipped, headings set the chapter", () => {
    const text = [
      "---", "code: X100", "---", "",
      "```", "Question in code :: no card", "```", "",
      "## Chapter 1",
      "What is economics? :: The study of choice ^k000001", "",
      "- Term A :: Definition A ^k000002", "- Term B ::: Definition B ^k000003", "",
      "Long question", "over two lines", "?", "Answer", "- with a list ^k000004", "",
      "## Chapter 2",
      "Reversed", "??", "Other way ^k000005", "",
      "The {{c1::marginal cost}} is the cost of the {{c2::last unit::hint}}. ^k000006", "",
      "Formula $a::b$ and `x::y` without separator", "",
      "Just a paragraph.",
    ].join("\n");
    expect(summary(text)).toEqual([
      ["basic", "What is economics?", "The study of choice", "k000001", "Chapter 1"],
      ["basic", "Term A", "Definition A", "k000002", "Chapter 1"],
      ["reversed", "Term B", "Definition B", "k000003", "Chapter 1"],
      ["basic", "Long question\nover two lines", "Answer\n- with a list", "k000004", "Chapter 1"],
      ["reversed", "Reversed", "Other way", "k000005", "Chapter 2"],
      ["cloze", "The {{c1::marginal cost}} is the cost of the {{c2::last unit::hint}}.", "", "k000006", "Chapter 2"],
    ]);
    const notes = parseCardText(text).notes;
    expect([notes[3]?.line, notes[3]?.lastLine]).toEqual([15, 19]);
    expect(warnings(text)).toEqual(["ignoredText@28", "ignoredText@30"]);
  });

  it("reads a cloze before ? as a cloze card with the lines after ? as its extra text", () => {
    expect(summary(["Die {{c1::Ableitung}} von x²", "?", "Gilt für jedes Polynom."].join("\n"))).toEqual([
      ["cloze", "Die {{c1::Ableitung}} von x²", "Gilt für jedes Polynom.", null, null],
    ]);
  });

  it("keeps cards apart that the plugin merged: every separator line starts a card", () => {
    const parsed = parseCardText("F1 :: A1\nF2 :: A2\nmore about A2");
    expect(parsed.notes.map((n) => [n.front, n.back])).toEqual([["F1", "A1"], ["F2", "A2\nmore about A2"]]);
    expect(parsed.warnings).toEqual([{ code: "mergedLine", line: 3 }]);
    expect(warnings("Question :: Answer\nsecond answer line")).toEqual([]);
  });

  it("doesn't split at :: inside words and keeps ^ text that is no note id", () => {
    expect(summary("In C++ std::vector grows")).toEqual([]);
    expect(warnings("In C++ std::vector grows")).toEqual(["separatorWithoutSpaces@1", "ignoredText@1"]);
    expect(summary("What is std::vector? :: A dynamic array")).toEqual([["basic", "What is std::vector?", "A dynamic array", null, null]]);
    expect(summary("Area\n?\nA = 10 ^2")).toEqual([["basic", "Area", "A = 10 ^2", null, null]]);
    expect(summary("Q :: A ^own-id")).toEqual([["basic", "Q", "A ^own-id", null, null]]);
  });

  it("finds separators only outside clozes, code and formulas", () => {
    expect(findSeparator("A :: B")).toEqual({ kind: "separator", index: 2, length: 2 });
    expect(findSeparator("A ::: B")).toEqual({ kind: "separator", index: 2, length: 3 });
    expect(findSeparator("A:: B")).toEqual({ kind: "separator", index: 1, length: 2 });
    expect(findSeparator("{{c1::x}} plain").kind).toBe("none");
    expect(findSeparator("`a::b` and $c::d$").kind).toBe("none");
    expect(findSeparator("a :::: b").kind).toBe("none");
    expect(findSeparator("A::B").kind).toBe("spaceless");
  });

  it("reads the cards after a lone '---' at the top that never closes", () => {
    expect(summary("---\nQ1 :: A1\nQ2 :: A2").map(([, front, back]) => [front, back])).toEqual([["Q1", "A1"], ["Q2", "A2"]]);
  });

  it("reports what it can't read instead of dropping it", () => {
    expect(parseCardText("")).toEqual({ notes: [], warnings: [] });
    expect(parseCardText("# Only a heading\n\n---")).toEqual({ notes: [], warnings: [] });
    expect(warnings(":: answer without question")).toEqual(["emptySide@1"]);
    expect(warnings("Question ::")).toEqual(["emptySide@1"]);
    expect(warnings("Question\n?")).toEqual(["emptySide@1"]);
    expect(warnings("Intro text\nQ :: A")).toEqual(["ignoredText@1"]);
    expect(summary("Intro text\nQ :: A")).toEqual([["basic", "Q", "A", null, null]]);
    expect(warnings("A :: B\n\n```\nnever closed :: x")).toEqual(["unclosedFence@3"]);
    const dup = parseCardText("A :: B ^k000001\n\nC :: D ^k000001");
    expect(dup.notes.map((n) => n.id)).toEqual(["k000001", null]);
    expect(dup.warnings).toEqual([{ code: "duplicateId", line: 3 }]);
  });

  it("takes a note id from any line of a multi-line card and strips invisible characters", () => {
    expect(summary("Question :: Answer ^k00a001\nand one more sentence")).toEqual([
      ["basic", "Question", "Answer\nand one more sentence", "k00a001", null],
    ]);
    expect(summary("G ^k00a002\n?\nH")).toEqual([["basic", "G", "H", "k00a002", null]]);
    expect(summary("Fr\u200Bage :: Ant\u202Ewort")).toEqual([["basic", "Frage", "Antwort", null, null]]);
    expect(splitNoteId("x ^k1a2b3c ")).toEqual({ text: "x", id: "k1a2b3c" });
  });
});

describe("cards and cloze", () => {
  it("derives card ids from the note id, one per cloze number", () => {
    expect(cardsOfNote({ id: "k1", kind: "basic", front: "A" }).map((c) => c.id)).toEqual(["k1"]);
    expect(cardsOfNote({ id: "k1", kind: "reversed", front: "A" }).map((c) => c.id)).toEqual(["k1", "k1-r"]);
    expect(cardsOfNote({ id: "k1", kind: "cloze", front: "{{c2::b}} {{c1::a}} {{c2::c}}" }).map((c) => c.id)).toEqual(["k1-c1", "k1-c2"]);
  });

  it("shows sides and cloze segments", () => {
    expect(cardFace({ kind: "reversed", front: "C", back: "D" }, 1)).toEqual({ kind: "text", prompt: "D", answer: "C" });
    expect(clozeSegments("The {{c1::capital}} is {{c2::Paris::city}}.", 2)).toEqual([
      { kind: "text", text: "The " },
      { kind: "gap", number: 1, text: "capital", hint: null, active: false },
      { kind: "text", text: " is " },
      { kind: "gap", number: 2, text: "Paris", hint: "city", active: true },
      { kind: "text", text: "." },
    ]);
    expect(clozePlain("A {{c1::gap::hint}} here")).toBe("A gap here");
  });
});
