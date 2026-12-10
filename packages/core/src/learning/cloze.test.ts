import { describe, expect, it } from "vitest";
import { seededUnit } from "../hash";
import { threadCpu } from "../testing/threadCpu";
import { clozeNumbers, clozePlain, clozeSegments, hasCloze, maskClozes } from "./cloze";
import { parseCardText } from "./parseText";

/** The regex the scanner replaced, with the functions as they were: the reference for what a gap is. */
const GAP = /\{\{c(\d{1,3})::([\s\S]*?)(?:::([\s\S]*?))?\}\}/g;
const reference = {
  hasCloze: (text: string) => new RegExp(GAP.source).test(text),
  clozeNumbers: (text: string) => {
    const numbers = new Set<number>();
    for (const match of text.matchAll(GAP)) if (Number(match[1]) >= 1) numbers.add(Number(match[1]));
    return [...numbers].sort((a, b) => a - b);
  },
  clozeSegments: (text: string, active: number) => {
    const out: unknown[] = [];
    let last = 0;
    for (const match of text.matchAll(GAP)) {
      const index = match.index ?? 0;
      if (index > last) out.push({ kind: "text", text: text.slice(last, index) });
      const number = Number(match[1]);
      out.push({ kind: "gap", number, text: match[2] ?? "", hint: match[3]?.trim() || null, active: number === active });
      last = index + match[0].length;
    }
    if (last < text.length) out.push({ kind: "text", text: text.slice(last) });
    return out;
  },
  clozePlain: (text: string) => text.replace(GAP, (_match, _n: string, answer: string) => answer),
  maskClozes: (text: string) => text.replace(GAP, (match) => "x".repeat(match.length)),
};

/** Pieces of the cloze alphabet (`{`, `}`, `c`, digits, `:`, letters, spaces, newlines), whole openings and closings among them. */
const PIECES = ["{{c", "{{c1::", "{{c1::", "{{c12::", "{{c1234::", "}}", "}}", "::", ":::", "{", "}", ":", "c", "0", "1", "7", "a", " ", "\n"];
const CHARS = "{}c0123456789:abxyz \n";

function randomText(seed: number): string {
  // The varying part first: FNV-1a barely mixes its last characters into the high bits.
  const pick = (n: number, k: number) => Math.floor(seededUnit(`${k}:${seed}:cloze-text`) * n);
  const fromPieces = seed % 3 !== 0;
  const length = pick(fromPieces ? 16 : 40, -1);
  let text = "";
  for (let k = 0; k < length; k++) text += fromPieces ? PIECES[pick(PIECES.length, k)] : CHARS[pick(CHARS.length, k)];
  return text;
}

describe("cloze scanner", () => {
  it("reads gaps as the regex did: the next }} closes, the first :: starts the hint, 1–3 digits", () => {
    expect(clozeSegments("{{c1::a::b::c}}", 1)).toEqual([{ kind: "gap", number: 1, text: "a", hint: "b::c", active: true }]);
    expect(clozeSegments("{{c1::a}}}", 0)).toEqual([
      { kind: "gap", number: 1, text: "a", hint: null, active: false },
      { kind: "text", text: "}" },
    ]);
    expect(clozeSegments("{{c1::::}}", 1)).toEqual([{ kind: "gap", number: 1, text: "", hint: null, active: true }]);
    expect(clozePlain("{{{c2::x\ny}} and {{c1:: open")).toBe("{x\ny and {{c1:: open");
    expect(hasCloze("{{c1234::x}}")).toBe(false);
    expect(hasCloze("{{c::x}}")).toBe(false);
    expect(clozeNumbers("{{c0::a}} {{c999::b}} {{c007::c}}")).toEqual([7, 999]);
    expect(maskClozes("A {{c1::b :: c}} :: D")).toBe("A xxxxxxxxxxxxxx :: D");
  });

  it("matches the regex it replaced on 12,000 random texts of the cloze alphabet", () => {
    let withGap = 0;
    let withHint = 0;
    for (let seed = 0; seed < 12_000; seed++) {
      const text = randomText(seed);
      const numbers = reference.clozeNumbers(text);
      const active = numbers[seed % (numbers.length + 1)] ?? 0;
      if (reference.hasCloze(text)) withGap++;
      if ([...text.matchAll(GAP)].some((match) => match[3] !== undefined)) withHint++;
      expect([hasCloze(text), clozeNumbers(text), clozeSegments(text, active), clozePlain(text), maskClozes(text)], JSON.stringify(text)).toEqual([
        reference.hasCloze(text),
        numbers,
        reference.clozeSegments(text, active),
        reference.clozePlain(text),
        reference.maskClozes(text),
      ]);
    }
    // The texts hit the cases that matter: plenty with gaps and hints, plenty without (about 2,200 and 1,200 of 12,000).
    expect(withGap).toBeGreaterThan(1_500);
    expect(withHint).toBeGreaterThan(800);
    expect(withGap).toBeLessThan(10_500);
  });

  it("4,000 bytes of unclosed gaps parse in under 50 ms", () => {
    const fill = (piece: string, prefix = "") => prefix + piece.repeat(Math.ceil((4_000 - prefix.length) / piece.length));
    for (const text of [fill("{{c1:: x "), fill("::", "{{c1::")]) {
      expect(text.length).toBeGreaterThanOrEqual(4_000);
      // Milliseconds are fine enough: the regex took seconds here.
      const { ms } = threadCpu(() => {
        parseCardText(text);
        clozeSegments(text, 1);
        clozePlain(text);
      });
      expect(ms).toBeLessThan(50);
    }
  });
});
