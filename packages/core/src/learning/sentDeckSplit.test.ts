import { describe, expect, it } from "vitest";
import { readSentDeck, type SentDeckResult } from "./sentDeck";
import { readSentDeckBefore } from "./testing/sentDeckBefore";

const deck = (result: SentDeckResult) => {
  if (result.kind !== "deck") throw new Error(`expected a deck, got ${JSON.stringify(result)}`);
  return result;
};
const lost = (result: SentDeckResult) => (result.kind === "linesLost" ? result.lost.map((l) => `${l.code}@${l.line}`) : result.kind);
const rows = (result: SentDeckResult) => deck(result).notes.map((n) => [n.kind, n.front, n.back, n.chapter, n.line, n.lastLine]);

// What an assistant sent on 24.11.2026, following the tool's "One card per line": refused then (`mixedBlock`, three lines lost).
const LIVE = [
  "# Grundbegriffe",
  "Ökonomisches Prinzip :: Ein Ziel mit möglichst geringem Mitteleinsatz erreichen …",
  "Opportunitätskosten :: Der entgangene Nutzen der besten nicht gewählten Alternative.",
  "Produktivität ::: Verhältnis von Ausbringungsmenge zu Einsatzmenge",
  "Die {{c1::Wirtschaftlichkeit}} ist das Verhältnis von Ertrag zu {{c2::Aufwand}}.",
].join("\n");

describe("a block whose every line is a card alone", () => {
  it("is read one note per line: the text an assistant sent live is taken", () => {
    expect(lost(readSentDeckBefore(LIVE))).toEqual(["mixedBlock@2", "mixedBlock@3", "mixedBlock@4"]);
    const result = deck(readSentDeck(LIVE));
    expect(rows(result)).toEqual([
      ["basic", "Ökonomisches Prinzip", "Ein Ziel mit möglichst geringem Mitteleinsatz erreichen …", "Grundbegriffe", 2, 2],
      ["basic", "Opportunitätskosten", "Der entgangene Nutzen der besten nicht gewählten Alternative.", "Grundbegriffe", 3, 3],
      ["reversed", "Produktivität", "Verhältnis von Ausbringungsmenge zu Einsatzmenge", "Grundbegriffe", 4, 4],
      ["cloze", "Die {{c1::Wirtschaftlichkeit}} ist das Verhältnis von Ertrag zu {{c2::Aufwand}}.", "", "Grundbegriffe", 5, 5],
    ]);
    expect(result.cards).toBe(6);
    expect(new Set(result.notes.map((n) => n.chapter))).toEqual(new Set(["Grundbegriffe"]));
    expect(result.kept).toEqual([]);
    // With blank lines between the lines, as the assistant's second try sent it: the same notes.
    expect(readSentDeck(LIVE.split("\n").join("\n\n")).kind).toBe("deck");
    expect(deck(readSentDeck(LIVE.split("\n").join("\n\n"))).notes.map((n) => [n.kind, n.front, n.back])).toEqual(
      result.notes.map((n) => [n.kind, n.front, n.back]),
    );
  });

  it("keeps the line numbers of the text as sent, inside a fence and beside lost lines of other blocks", () => {
    const fenced = deck(readSentDeck(`\n\`\`\`text\n${LIVE}\n\`\`\`\n`));
    expect(fenced.notes.map((n) => [n.line, n.lastLine])).toEqual([[4, 4], [5, 5], [6, 6], [7, 7]]);
    const mixed = readSentDeck(`Einleitung ohne Karte\n\n${LIVE}\n\nGeld :: money\nmehr dazu`);
    expect(lost(mixed)).toEqual(["ignoredText@1"]);
    expect(mixed.kind === "linesLost" && mixed.kept).toEqual([]);
    expect(lost(readSentDeck(`${LIVE}\n\nWas ist Geld?\n?\nZahlungsmittel\nGeld :: money`))).toEqual(["mixedBlock@10"]);
  });

  it("mixes one-line cards and one-line clozes in any order, as a list and with ids", () => {
    const text = "- Haus :: house\nDie {{c1::Katze}} schläft.\n2. Baum ::: tree ^k1a2b3c\nDer {{c1::Hund}} bellt {{c2::laut::wie?}}.";
    expect(lost(readSentDeckBefore(text))).toEqual(["mixedBlock@1", "mixedBlock@3"]);
    const result = deck(readSentDeck(text));
    expect(rows(result)).toEqual([
      ["basic", "Haus", "house", null, 1, 1],
      ["cloze", "Die {{c1::Katze}} schläft.", "", null, 2, 2],
      ["reversed", "Baum", "tree", null, 3, 3],
      ["cloze", "Der {{c1::Hund}} bellt {{c2::laut::wie?}}.", "", null, 4, 4],
    ]);
    expect(result.notes.map((n) => n.id)).toEqual([null, null, null, null]);
    expect(result.cards).toBe(6);
    // A cloze line that holds ` :: ` beside its gap is one cloze card alone, as it is in its own block.
    expect(rows(readSentDeck("Q :: A\nIn Haskell hat {{c1::map}} den Typ map :: (a -> b)."))).toEqual([
      ["basic", "Q", "A", null, 1, 1],
      ["cloze", "In Haskell hat {{c1::map}} den Typ map :: (a -> b).", "", null, 2, 2],
    ]);
  });

  it("leaves a block it took before as it was, even one of one-line clozes", () => {
    // Two one-line clozes without a `::` line were one cloze note before, taken: they stay one, so no text taken before reads
    // differently (sentDeckEquivalence.test.ts).
    const clozes = "Die {{c1::Katze}} schläft.\nDer {{c1::Hund}} bellt.";
    expect(readSentDeck(clozes)).toEqual(readSentDeckBefore(clozes));
    expect(rows(readSentDeck(clozes))).toEqual([["cloze", clozes, "", null, 1, 2]]);
    expect(deck(readSentDeck(clozes)).cards).toBe(1);
    // A `::` line and a cloze line that both sit in a gap opened on the first line: one cloze note, taken before and now.
    const spanning = "Wie beginnt eine Lücke? :: `{{c1::`\nDie {{c1::Katze}} schläft.";
    expect(readSentDeckBefore(spanning).kind).toBe("deck");
    expect(readSentDeck(spanning)).toEqual(readSentDeckBefore(spanning));
  });
});

describe("a block with a line that is no card alone", () => {
  const before = (text: string) => expect(readSentDeck(text), text).toEqual(readSentDeckBefore(text));

  it("reads as before: a multi-line answer, a `?` card, a multi-line cloze", () => {
    const texts = [
      // A line without separator joins the answer above: taken with a kept line, or refused when a gap makes it a cloze note.
      "Q :: A\nmehr dazu\nR :: B",
      "Q :: A\nmehr dazu\nDie {{c1::Katze}} schläft.",
      // A `?` or `??` card with `::` lines or clozes around it.
      "Haus :: house\nWas ist ein Verb?\n?\nein Tätigkeitswort",
      "Die {{c1::Katze}} schläft.\n?\nKatze :: cat",
      "Haus\n??\nhouse\nBaum :: tree",
      // A cloze over two lines beside `::` lines.
      "Q :: A\nDie {{c1::Katze\nschläft}}.",
      "Q :: A\nDie {{c1::Katze}}\nschläft.",
    ];
    for (const text of texts) before(text);
    expect(lost(readSentDeck(texts[1] as string))).toEqual(["mixedBlock@1"]);
    expect(lost(readSentDeck(texts[2] as string))).toEqual(["mixedBlock@1"]);
    expect(lost(readSentDeck(texts[5] as string))).toEqual(["mixedBlock@1"]);
    expect(deck(readSentDeck(texts[0] as string)).kept).toEqual([{ code: "mergedLine", line: 2 }]);
  });

  it("reads as before where one line alone loses something: an open gap, an empty side, a c0 gap, plain text", () => {
    const texts = [
      "Q :: A\nDie {{c1::Katze}} und {{c2::Hund.",
      "Q :: A {{c1::b\nDie {{c1::Katze}} schläft.",
      "Q :: A\n:: ohne Frage\nDie {{c1::Katze}} schläft.",
      "Q :: A\n{{c0::nur}} Null\nDie {{c1::Katze}} schläft.",
      "Einleitung\nQ :: A\nDie {{c1::Katze}} schläft.",
      "Q :: A\nwie std::vector\nDie {{c1::Katze}} schläft.",
    ];
    for (const text of texts) before(text);
    expect(lost(readSentDeck(texts[0] as string))).toEqual(["mixedBlock@1", "unclosedCloze@2"]);
    expect(lost(readSentDeck(texts[2] as string))).toEqual(["mixedBlock@1", "mixedBlock@2"]);
    expect(lost(readSentDeck(texts[3] as string))).toEqual(["mixedBlock@1"]);
    expect(lost(readSentDeck(texts[4] as string))).toEqual(["mixedBlock@2"]);
  });

  it("names a lone line that loses something as before, without reading it twice over", () => {
    for (const text of ["Die {{c1:: Katze schläft.", "Die {{c1::Katze}} und {{c2::Hund.", "{{c0::nur}} Null"]) before(text);
  });
});
