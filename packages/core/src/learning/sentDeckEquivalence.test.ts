/**
 * Reading a block of one-line cards one note per line changes no text the reader took before: over seeded texts built from lines
 * near every rule (cards, clozes open and closed, `?` lines, code, ids, invisible characters, headings, fences), a text that
 * `readSentDeckBefore` (the reader at 132c4c4d) took reads identically, and a text it refused is refused the same or loses fewer
 * lines, never a line it kept; a text it takes only now reads each one-line note as its line alone.
 */
import { describe, expect, it } from "vitest";
import { seededUnit } from "../hash";
import { readSentDeck, type SentDeckResult } from "./sentDeck";
import { readSentDeckBefore } from "./testing/sentDeckBefore";

const LINES = [
  "Haus :: house",
  "Baum ::: tree",
  "- Kind :: child",
  "1. Hund :: dog",
  "Q :: A ^k1a2b3c",
  "Die {{c1::Katze}} schläft.",
  "Der {{c1::Hund}} bellt {{c2::laut::wie?}}.",
  "{{c2::Rom}} liegt in {{c1::Italien}}",
  "{{c0::nur}} Null",
  "Die {{c1::Katze",
  "schläft}}.",
  "x}} und {{c2::y}}",
  "Q :: {{c1::a}}",
  "Q :: A {{c1::b",
  "Der Operator {{c1::a :: b}} hängt an.",
  "In Haskell hat {{c1::map}} den Typ map :: (a -> b).",
  "Wie beginnt eine Lücke? :: `{{c1::`",
  "Lücke :: $\\{{c1::$",
  "`Katze :: cat`",
  "$f :: g$",
  "`{{c1::Wort}}`",
  "wie std::vector",
  ":: ohne Frage",
  "ohne Antwort ::",
  "?",
  "??",
  "?​",
  "Die {{c1::Katze}​} schläft.",
  "Antwort",
  "mehr dazu",
  "# Kapitel",
  "## Teil ^k000001",
  "---",
  "...",
  "```",
  "~~~",
  "",
  "",
  "",
];

const COMMON = [...LINES.slice(0, 8), ""];

/** A text of 1–8 lines from LINES, sometimes inside one fence; deterministic for its number. */
function textOf(n: number): string {
  const pick = (k: number, size: number) => Math.floor(seededUnit(`${n}:${k}:sent-deck-equivalence`) * size);
  const count = 1 + pick(0, 8);
  // Half the lines are the common ones (cards, clozes, a blank), so many texts are taken and many blocks are split.
  const line = (k: number) => {
    const at = pick(k + 1, LINES.length * 2);
    return (at < LINES.length ? LINES[at] : COMMON[at % COMMON.length]) as string;
  };
  const lines = Array.from({ length: count }, (_, k) => line(k));
  return pick(99, 8) === 0 ? ["```", ...lines, "```"].join("\n") : lines.join("\n");
}

const lostLines = (result: SentDeckResult) => (result.kind === "linesLost" ? result.lost : []);
const keptLines = (result: SentDeckResult) => (result.kind === "linesLost" || result.kind === "deck" ? result.kept : []);
const key = (l: { code: string; line: number }) => `${l.code}@${l.line}`;

describe("reading a block of one-line cards one note per line", () => {
  // 16,000 texts read twice and more: about 2 s on a quiet PC.
  it("reads every text taken before as before, and refuses a refused one at most at the same lines", { timeout: 60_000 }, () => {
    let taken = 0;
    let nowTaken = 0;
    let fewer = 0;
    // Mismatches are collected and compared once: an `expect` per note made the test ten times slower.
    const wrong: string[] = [];
    for (let n = 0; n < 16_000; n++) {
      const text = textOf(n);
      const before = readSentDeckBefore(text);
      const after = readSentDeck(text);
      if (before.kind !== "linesLost") {
        taken++;
        if (JSON.stringify(after) !== JSON.stringify(before)) wrong.push(`reads differently: ${JSON.stringify(text)}`);
        continue;
      }
      // Splitting can raise the card count, so at the caps a block refused before may now be over a cap; the generated texts
      // stay far below the caps, where an overCap can only be a bug.
      if (after.kind === "overCap") wrong.push(`over a cap only now: ${JSON.stringify(text)}`);
      if (after.kind === "deck") {
        nowTaken++;
        // Each one-line note is its line read alone, as if blank lines stood around it.
        const sent = text.split("\n");
        for (const note of after.notes.filter((one) => one.line === one.lastLine)) {
          const alone = readSentDeck(sent[note.line - 1] ?? "");
          const card = alone.kind === "deck" && alone.notes.length === 1 ? alone.notes[0] : null;
          if (card?.kind !== note.kind || card.front !== note.front || card.back !== note.back) {
            wrong.push(`line ${note.line} not as alone: ${JSON.stringify(text)}`);
          }
        }
      } else if (JSON.stringify(after) !== JSON.stringify(before)) fewer++;
      // It loses no line it didn't lose before, and reports the lines it kept before, no more (a split adds no kept line).
      const was = new Set(lostLines(before).map(key));
      for (const line of lostLines(after)) if (!was.has(key(line))) wrong.push(`${key(line)} new in ${JSON.stringify(text)}`);
      if (JSON.stringify(keptLines(after)) !== JSON.stringify(before.kept)) wrong.push(`kept differs: ${JSON.stringify(text)}`);
    }
    expect(wrong.slice(0, 10)).toEqual([]);
    // Not vacuous (at this commit 4,319 taken before, 3,042 refused before and taken now, 624 refused at fewer lines).
    expect(taken).toBeGreaterThan(4_000);
    expect(nowTaken).toBeGreaterThan(2_500);
    expect(fewer).toBeGreaterThan(500);
  });
});
