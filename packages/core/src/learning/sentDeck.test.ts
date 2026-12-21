import { describe, expect, it } from "vitest";
import { readSentDeck, SENT_DECK_CAPS, type SentDeckResult } from "./sentDeck";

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
