import { describe, expect, it } from "vitest";
import { CARD_TEXT_CAPS, readCardEdits, readSentDeck, SENT_DECK_CAPS, type SentDeckResult } from "./sentDeck";

const deck = (result: SentDeckResult) => {
  if (result.kind !== "deck") throw new Error(`expected deck, got ${JSON.stringify(result)}`);
  return result;
};
const lost = (result: SentDeckResult) =>
  result.kind === "linesLost" ? result.lost.map((l) => `${l.code}@${l.line}`) : result.kind;
const lines = (n: number, line: (i: number) => string) => Array.from({ length: n }, (_, i) => line(i)).join("\n");

describe("readSentDeck", () => {
  it("reads one-line and multi-line notes, strips note ids, and unwraps a single outer fence", () => {
    const r = deck(readSentDeck("```\n## Verben\ngehen ::: to go ^k1a2b3c\nDie {{c1::Katze}} {{c2::schläft}}.\n```"));
    expect(r.notes.map((n) => [n.kind, n.id, n.chapter, n.line])).toEqual([
      ["reversed", null, "Verben", 3],
      ["cloze", null, "Verben", 4],
    ]);
    expect(r.cards).toBe(4);
    expect(readSentDeck("")).toEqual({ kind: "empty" });
  });

  it("enforces byte, line, and card caps", () => {
    const full = `Frage :: ${"ä".repeat(7_995)}x`;
    expect(deck(readSentDeck(full)).cards).toBe(1);
    expect(readSentDeck(`${full}x`)).toEqual({
      kind: "overCap",
      cap: "bytes",
      max: SENT_DECK_CAPS.bytes,
      actual: 16_001,
    });
    expect(readSentDeck(lines(401, (i) => `W${i} :: w${i}`))).toEqual({
      kind: "overCap",
      cap: "lines",
      max: SENT_DECK_CAPS.lines,
      actual: 401,
    });
    const cloze = (n: number) => Array.from({ length: n }, (_, i) => `{{c${i + 1}::w${i}}}`).join(" ");
    expect(readSentDeck(`${lines(300, (i) => `W${i} ::: w${i}`)}\n\n${cloze(401)}`)).toEqual({
      kind: "overCap",
      cap: "cards",
      max: SENT_DECK_CAPS.cards,
      actual: 1_001,
    });
  });

  it("flags lost lines: front matter, inner code blocks, unclosed clozes, and mixed blocks", () => {
    expect(lost(readSentDeck("---\ntitle: V\n---\nQ :: A"))).toEqual(["frontMatter@1"]);
    expect(lost(readSentDeck("Q :: A\n\n```\ncode :: x\n```\nR :: B"))).toEqual(["codeBlock@3"]);
    expect(lost(readSentDeck("Die {{c1::Katze}} und {{c2::Hund."))).toEqual(["unclosedCloze@1"]);
    expect(lost(readSentDeck("gehen :: to go\nDie {{c1::Katze}}\nschläft."))).toEqual(["mixedBlock@1"]);
    expect(lost(readSentDeck("Haus\n??\nhouse\nBaum :: tree"))).toEqual(["mixedBlock@4"]);
    expect(lost(readSentDeck("Was heißt Haus?\n?\nhouse\nDie {{c1::Katze}} schläft."))).toEqual(["mixedBlock@4"]);
  });
});

describe("readCardEdits", () => {
  it("keeps the notes' ids, takes the larger caps, and loses no copy of an id silently", () => {
    const r = readCardEdits("# K1\ngehen ::: to go ^k1a2b3c\nneu :: new\n\nWas ist das?\n?\nEine Antwort. ^k9z8y7x");
    expect(r.kind === "deck" && r.notes.map((n) => [n.id, n.kind, n.chapter])).toEqual([
      ["k1a2b3c", "reversed", "K1"],
      [null, "basic", "K1"],
      ["k9z8y7x", "basic", "K1"],
    ]);
    const twice = readCardEdits("a :: b ^k1a2b3c\nc :: d ^k1a2b3c");
    expect(twice).toMatchObject({ kind: "linesLost", lost: [{ code: "duplicateId", line: 2 }] });
    const split = readCardEdits("Haus :: house ^k1a2b3c\n\nDie {{c1::Katze}} schläft. ^k1a2b3c\nBaum :: tree ^k1a2b3d");
    expect(split).toMatchObject({ kind: "linesLost", lost: [{ code: "duplicateId", line: 3 }] });
    const gaps = readCardEdits("Die {{c1::Katze}} schläft. ^k1a2b3c\nBaum :: tree ^k1a2b3d");
    expect(gaps.kind === "deck" && gaps.notes.map((n) => n.id)).toEqual(["k1a2b3c", "k1a2b3d"]);
    const long = lines(CARD_TEXT_CAPS.lines, (i) => `W${i} :: w${i}`);
    expect([readSentDeck(long).kind, readSentDeck(long, CARD_TEXT_CAPS).kind, readCardEdits(long).kind]).toEqual([
      "overCap",
      "deck",
      "deck",
    ]);
  });

  it("refuses a rewrite that would take part of the question away, and takes it written over several lines", () => {
    const refused = [
      ["1. Gossensches Gesetz :: Sättigung ^k1a2b3c", "rewriteLosesMarker"],
      ["- Was heißt Haus? :: house ^k1a2b3c", "rewriteLosesMarker"],
      ["std :: vector :: ein Feld ^k1a2b3c", "rewriteSplitsTwice"],
      ["a ::: b :: c ^k1a2b3c", "rewriteSplitsTwice"],
    ] as const;
    for (const [text, code] of refused)
      expect(readCardEdits(`neu :: new\n${text}`), text).toMatchObject({
        kind: "linesLost",
        lost: [{ code, line: 2 }],
      });
    const front = (text: string) => {
      const r = readCardEdits(text);
      return r.kind === "deck" ? r.notes.map((n) => [n.id, n.front]) : r.kind;
    };
    expect(front("1. Gossensches Gesetz\n?\nSättigung ^k1a2b3c")).toEqual([["k1a2b3c", "1. Gossensches Gesetz"]]);
    expect(front("`std :: vector` :: ein Feld ^k1a2b3c")).toEqual([["k1a2b3c", "`std :: vector`"]]);
    // A new card stays what every import makes of the line, and a sent deck has no notes to rewrite.
    expect(front("1. Gossensches Gesetz :: Sättigung")).toEqual([[null, "Gossensches Gesetz"]]);
    expect(readSentDeck("- a :: b :: c ^k1a2b3c").kind).toBe("deck");
  });
});
