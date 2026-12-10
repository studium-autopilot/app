import { describe, expect, it, vi } from "vitest";
import { parseCardText } from "./parseText";
import type * as ParseText from "./parseText";
import { readSentDeck, SENT_DECK_CAPS, type SentDeckResult } from "./sentDeck";

// The real parser, watched, so a test can show a cap refused the text before any parsing.
vi.mock("./parseText", async (importOriginal) => {
  const actual = await importOriginal<typeof ParseText>();
  return { ...actual, parseCardText: vi.fn(actual.parseCardText) };
});

const deck = (result: SentDeckResult) => {
  if (result.kind !== "deck") throw new Error(`expected a deck, got ${JSON.stringify(result)}`);
  return result;
};
const lost = (result: SentDeckResult) => (result.kind === "linesLost" ? result.lost.map((l) => `${l.code}@${l.line}`) : result.kind);
const kept = (result: SentDeckResult) => (result.kind === "deck" || result.kind === "linesLost" ? result.kept.map((l) => `${l.code}@${l.line}`) : []);
const lines = (n: number, line: (i: number) => string) => Array.from({ length: n }, (_, i) => line(i)).join("\n");

describe("a sent deck", () => {
  it("reads notes and counts their cards", () => {
    const result = deck(readSentDeck("## Verben\ngehen ::: to go\nsehen :: to see\n\nDie {{c1::Katze}} {{c2::schläft}}."));
    expect(result.notes.map((n) => [n.kind, n.front, n.back, n.chapter, n.line])).toEqual([
      ["reversed", "gehen", "to go", "Verben", 2],
      ["basic", "sehen", "to see", "Verben", 3],
      ["cloze", "Die {{c1::Katze}} {{c2::schläft}}.", "", "Verben", 5],
    ]);
    expect(result.cards).toBe(5);
    expect(result.kept).toEqual([]);
  });

  it("A deck never carries a note id", () => {
    const result = deck(readSentDeck("A :: B ^k1a2b3c\n\nC :: D ^k1a2b3c\n\nE\n?\nF ^k000001"));
    expect(result.notes.map((n) => [n.front, n.back, n.id])).toEqual([["A", "B", null], ["C", "D", null], ["E", "F", null]]);
    // The parser reports the second k1a2b3c as a duplicate; without ids that says nothing.
    expect(parseCardText("A :: B ^k1a2b3c\n\nC :: D ^k1a2b3c").warnings.map((w) => w.code)).toEqual(["duplicateId"]);
    expect(result.kept).toEqual([]);
  });

  it("refuses more than 16,000 bytes and 400 lines before parsing", () => {
    // UTF-8 bytes, not characters: "ä" is two, "😀" four.
    const full = `Frage :: ${"ä".repeat(7_995)}x`;
    const four00 = lines(400, (i) => `Wort ${i} :: word ${i}`);
    const calls = () => vi.mocked(parseCardText).mock.calls.length;
    const before = calls();
    expect(deck(readSentDeck(full)).cards).toBe(1);
    expect(deck(readSentDeck(`${four00}\n`)).notes).toHaveLength(400);
    expect(calls()).toBe(before + 2);

    expect(readSentDeck(`${full}x`)).toEqual({ kind: "overCap", cap: "bytes", max: 16_000, actual: 16_001 });
    expect(readSentDeck(`Q :: ${"😀".repeat(3_999)}`)).toEqual({ kind: "overCap", cap: "bytes", max: 16_000, actual: 16_001 });
    // A lone surrogate is sent as U+FFFD, three bytes.
    expect(readSentDeck(`Q :: ${"😀".repeat(3_998)}\ud800a`)).toEqual({ kind: "overCap", cap: "bytes", max: 16_000, actual: 16_001 });
    expect(readSentDeck(`${four00}\nWort 400 :: word 400`)).toEqual({ kind: "overCap", cap: "lines", max: 400, actual: 401 });
    expect(readSentDeck(`${four00}\r\n\r\n`)).toEqual({ kind: "overCap", cap: "lines", max: 400, actual: 401 });
    expect(calls()).toBe(before + 2);
  });

  it("refuses more than 1,000 cards", () => {
    const cloze = (count: number) => Array.from({ length: count }, (_, i) => `{{c${i + 1}::w${i}}}`).join(" ");
    const reversed = lines(300, (i) => `Wort ${i} ::: word ${i}`);
    expect(deck(readSentDeck(`${reversed}\n\n${cloze(400)}`)).cards).toBe(SENT_DECK_CAPS.cards);
    expect(readSentDeck(`${reversed}\n\n${cloze(401)}`)).toEqual({ kind: "overCap", cap: "cards", max: 1_000, actual: 1_001 });
  });

  it("unwraps one fence around the whole text and keeps the sent text's line numbers", () => {
    const result = deck(readSentDeck("\n```text\nQ :: A\nmore\nR :: B\n```\n\n"));
    expect(result.notes.map((n) => [n.front, n.back, n.line, n.lastLine])).toEqual([["Q", "A\nmore", 3, 4], ["R", "B", 5, 5]]);
    expect(result.kept).toEqual([{ code: "mergedLine", line: 4 }]);
    expect(deck(readSentDeck("~~~\nWas beginnt Code? :: ```\n~~~")).notes.map((n) => [n.front, n.back])).toEqual([["Was beginnt Code?", "```"]]);
    expect(readSentDeck("```\n```")).toEqual({ kind: "empty" });
  });

  it("counts a second fence, an inner code block and a front matter as lost lines", () => {
    expect(lost(readSentDeck("```\nQ :: A\n```\n```\nR :: B\n```"))).toEqual(["codeBlock@1", "codeBlock@4"]);
    expect(lost(readSentDeck("Q :: A\n\n```\ncode :: x\n```\nR :: B"))).toEqual(["codeBlock@3"]);
    expect(lost(readSentDeck("````\nQ :: A\n\n```js\nx :: y\n```\n````"))).toEqual(["codeBlock@4"]);
    expect(lost(readSentDeck("---\ntitle: Vokabeln\n---\nQ :: A"))).toEqual(["frontMatter@1"]);
    expect(lost(readSentDeck("```\n---\nQ :: A\n---\nR :: B\n```"))).toEqual(["frontMatter@2"]);
    // An unclosed front matter is none: the parser reads the cards after the lone "---", and nothing is lost.
    expect(parseCardText("---\nQ :: A\nR :: B").notes).toHaveLength(2);
    expect(deck(readSentDeck("---\nQ :: A\nR :: B")).notes).toHaveLength(2);
  });

  it("counts the parser's lost lines and a note without a card as lost, merged lines and :: without spaces as kept", () => {
    const result = readSentDeck("Intro\nQ :: A\n\n:: no question\n\n{{c0::nur}} Null\n\nF :: A\nmehr\nG :: B\n\n```\nopen :: x");
    expect(lost(result)).toEqual(["ignoredText@1", "emptySide@4", "noCard@6", "unclosedFence@12"]);
    expect(kept(result)).toEqual(["mergedLine@9"]);
    const spaceless = deck(readSentDeck("Q :: A\nwie std::vector"));
    expect(spaceless.notes.map((n) => n.back)).toEqual(["A\nwie std::vector"]);
    expect(spaceless.kept).toEqual([{ code: "separatorWithoutSpaces", line: 2 }]);
  });

  it("counts a gap opening that never closes as lost", () => {
    // The parser reads `{{c1` :: `Katze schläft.` as a basic card, and a gap line under a `::` line as part of its answer.
    expect(parseCardText("Die {{c1:: Katze schläft.").notes.map((n) => [n.kind, n.front])).toEqual([["basic", "Die {{c1"]]);
    expect(lost(readSentDeck("Die {{c1:: Katze schläft."))).toEqual(["unclosedCloze@1"]);
    const merged = readSentDeck("Katze :: cat\nDie {{c1::Katze schläft.");
    expect(lost(merged)).toEqual(["unclosedCloze@2"]);
    expect(kept(merged)).toEqual(["separatorWithoutSpaces@2"]);
    // Alone the line is no card at all; it is named as an unclosed gap only where the parser made a card of it.
    expect(lost(readSentDeck("Die {{c1::Katze schläft."))).toEqual(["ignoredText@1"]);
    // Next to a gap that closes, after the `?` of a cloze, in the answer of a multi-line card, and inside an unwrapped fence.
    expect(lost(readSentDeck("Die {{c1::Katze}} und {{c2::Hund."))).toEqual(["unclosedCloze@1"]);
    expect(lost(readSentDeck("Die {{c1::Katze}}\n?\nauch {{c2::Hund"))).toEqual(["unclosedCloze@3"]);
    expect(lost(readSentDeck("Tier\n?\nDie {{c1::Katze"))).toEqual(["unclosedCloze@3"]);
    expect(lost(readSentDeck("```\nQ :: A\n\nDie {{c1:: Katze schläft.\n```"))).toEqual(["unclosedCloze@4"]);
  });

  it("counts a `::` line a cloze note swallows as lost", () => {
    // One gap makes the whole block one cloze note: its `::` lines are no cards of their own. Where every line alone is a card,
    // the block is read one note per line instead (`sentDeckSplit.test.ts`); here the cloze runs over two lines.
    const block = "gehen :: to go\nsehen ::: to see\nDie {{c1::Katze}}\nschläft.\n- laufen :: to run";
    expect(parseCardText(block).notes.map((n) => n.kind)).toEqual(["cloze"]);
    expect(lost(readSentDeck(block))).toEqual(["mixedBlock@1", "mixedBlock@2", "mixedBlock@5"]);
    expect(lost(readSentDeck("Q :: A\nDie {{c1::Katze}} schläft.\n?\nextra"))).toEqual(["mixedBlock@1"]);
    // A blank line between them makes them separate notes.
    expect(deck(readSentDeck("gehen :: to go\n\nDie {{c1::Katze}} schläft.")).cards).toBe(2);
  });

  it("counts a line a `?` card swallows as lost", () => {
    // Without blank lines the parser makes each of these one card, with no warning.
    const twoQuestions = "Was heißt Haus?\n?\nhouse\nWas heißt Baum?\n?\ntree";
    const vocabAbove = "Haus :: house\nBaum :: tree\nWas ist ein Verb?\n?\nein Tätigkeitswort";
    const vocabBelow = "Haus\n??\nhouse\nBaum :: tree";
    const clozeExtra = "Die {{c1::Katze}} schläft.\n?\nKatze :: cat\nschlafen ::: to sleep";
    for (const text of [twoQuestions, vocabAbove, vocabBelow, clozeExtra]) {
      expect(parseCardText(text).notes, text).toHaveLength(1);
      expect(parseCardText(text).warnings, text).toEqual([]);
    }
    expect(lost(readSentDeck(twoQuestions))).toEqual(["mixedBlock@5"]);
    expect(lost(readSentDeck(vocabAbove))).toEqual(["mixedBlock@1", "mixedBlock@2"]);
    expect(lost(readSentDeck(vocabBelow))).toEqual(["mixedBlock@4"]);
    expect(lost(readSentDeck(clozeExtra))).toEqual(["mixedBlock@3", "mixedBlock@4"]);
    expect(lost(readSentDeck("A\n?\nB\n??\nC"))).toEqual(["mixedBlock@4"]);
    // The `?` line is found on the trimmed line, as the parser finds it: with a zero-width space it is no `?` line there, and
    // the cloze note keeps it and the `::` line below as text.
    const invisible = "Die {{c1::Katze}}\n?​\nQ :: A";
    expect(parseCardText(invisible).notes.map((n) => [n.kind, n.front])).toEqual([["cloze", "Die {{c1::Katze}}\n?\nQ :: A"]]);
    expect(lost(readSentDeck(invisible))).toEqual(["mixedBlock@2", "mixedBlock@3"]);

    // In backticks or `$…$` the line is text; after a blank line, a card of its own.
    expect(deck(readSentDeck("Was heißt Haus?\n?\nhouse\n\nWas heißt Baum?\n?\ntree")).cards).toBe(2);
    expect(deck(readSentDeck("Haus :: house\nBaum :: tree\n\nWas ist ein Verb?\n?\nein Tätigkeitswort")).cards).toBe(3);
    expect(deck(readSentDeck("Haus\n??\nhouse\n\nBaum :: tree")).cards).toBe(3);
    expect(deck(readSentDeck("Die {{c1::Katze}} schläft.\n?\n`Katze :: cat`\n\nschlafen ::: to sleep")).cards).toBe(3);
    expect(deck(readSentDeck("Typ von map?\n?\n`map :: (a -> b) -> [a] -> [b]`\n$f :: g$")).cards).toBe(1);
  });

  it("counts a gap a `?` card's answer or a cloze's extra text swallows as lost", () => {
    // The parser keeps such a gap as text, braces and all, with no warning: it gives no card.
    const basic = "Was heißt Haus?\n?\nhouse\nDie {{c1::Katze}} schläft.";
    const reversed = "Haus\n??\nhouse\nDie {{c1::Katze}} schläft.";
    const clozeExtra = "Die {{c1::Katze}} schläft.\n?\nDer {{c1::Hund}} bellt.";
    expect(parseCardText(basic).notes.map((n) => [n.kind, n.back])).toEqual([["basic", "house\nDie {{c1::Katze}} schläft."]]);
    for (const text of [basic, reversed, clozeExtra]) expect(parseCardText(text).warnings, text).toEqual([]);
    expect(lost(readSentDeck(basic))).toEqual(["mixedBlock@4"]);
    expect(lost(readSentDeck(reversed))).toEqual(["mixedBlock@4"]);
    expect(lost(readSentDeck(clozeExtra))).toEqual(["mixedBlock@3"]);
    expect(lost(readSentDeck("Die {{c1::Katze}} schläft.\n?\nDer {{c1::Hund}} :: dog"))).toEqual(["mixedBlock@3"]);
    // A gap over two lines: each line it touches.
    expect(lost(readSentDeck("Tier\n?\nDie {{c1::Katze\nschläft}}."))).toEqual(["mixedBlock@3", "mixedBlock@4"]);

    // In inline code or `$…$` the gap is text the student is meant to see.
    expect(deck(readSentDeck("Wie schreibt man eine Lücke?\n?\n`{{c1::Wort}}`")).cards).toBe(1);
    expect(deck(readSentDeck("Wie schreibt man eine Lücke?\n?\n${{c1::Wort}}$")).cards).toBe(1);
    expect(deck(readSentDeck("Die {{c1::Katze}} schläft.\n?\nGeschrieben `{{c2::Wort}}`.")).cards).toBe(1);
    // Such a line is still read for a ` :: ` outside the gap: an answer may not hold one, gap or not.
    expect(lost(readSentDeck("Die {{c1::Katze}} schläft.\n?\n`{{c1::x}}` heißt :: Lücke"))).toEqual(["mixedBlock@3"]);
    expect(lost(readSentDeck("Lücke?\n?\n`{{c1::x}}` heißt :: Lücke"))).toEqual(["mixedBlock@3"]);
  });

  it("takes a correct cloze or Q :: A deck that looks like either", () => {
    const accepted = [
      // Extra text after `?`, its `::` lines in backticks.
      "Die {{c1::Katze}} schläft.\n?\n`Katze :: cat`\n`schlafen :: to sleep`",
      // ` :: ` on a gap's own line, in a gap, in a hint, in a gap over two lines.
      "In Haskell hat {{c1::map}} den Typ map :: (a -> b) -> [a] -> [b].",
      "Der Operator {{c1::a :: b}} hängt an.",
      "Die {{c1::Katze::Tier :: Haus}} schläft.",
      "Die {{c1::Katze\nQ :: A}} schläft.",
      // `::` without spaces, inline code and `$…$`.
      "Der {{c1::Vektor}} heißt\nin C++ std::vector.",
      "Q :: A\nwie std::vector",
      "Der {{c1::Typ}} steht\nhinter `x :: Int`.",
      "Die {{c1::Ableitung}} ist\n$f :: g$ gilt.",
      "Wie beginnt eine Lücke? :: `{{c1::`",
      "Lücke :: $\\{{c1::$",
      "Wie beginnt eine Lücke?\n?\nMit `{{c1::` und endet mit `}}`.",
      // A note id is split off and invisible characters dropped before the line is read, as the parser does.
      "Die {{c1::Katze}}\nschläft ^k1a2b3c",
      "Die {{c1::Katze}​} schläft.\nund {{c2::lange}­}.",
    ];
    for (const text of accepted) expect(readSentDeck(text).kind, text).not.toBe("linesLost");
    expect(deck(readSentDeck(accepted[0] as string)).notes.map((n) => n.kind)).toEqual(["cloze"]);
    expect(deck(readSentDeck(accepted[10] as string)).notes.map((n) => n.back)).toEqual(["$\\{{c1::$"]);
  });

  it("says when there is no card", () => {
    expect(readSentDeck("")).toEqual({ kind: "empty" });
    expect(readSentDeck("\n  \n# Nur eine Überschrift\n\n---\n")).toEqual({ kind: "empty" });
    expect(lost(readSentDeck("Nur ein Absatz."))).toEqual(["ignoredText@1"]);
  });
});
