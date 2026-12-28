/**
 * Cloze text: `{{c1::answer}}` or `{{c1::answer::hint}}`; one card per number. The app renders segments: the active gap as
 * "[…]" (or the hint) on the front and highlighted on the back, other gaps as plain text.
 */

export type ClozeSegment =
  | { kind: "text"; text: string }
  | { kind: "gap"; number: number; text: string; hint: string | null; active: boolean };

interface Gap {
  start: number;
  end: number;
  number: number;
  answer: string;
  /** The raw text after the gap's first `::`, or null without one. */
  hint: string | null;
}

const isDigit = (code: number) => code >= 48 && code <= 57;

/**
 * Where a gap's text ends: the first `}}` outside the braces it opened itself, so a formula with nested braces
 * (`{{c1::$e^{x_{1}}$}}`) stays whole. Braces that don't pair up before the next gap opens count as text: then the first `}}` ends
 * it.
 */
function gapEnd(text: string, body: number, first: number): number {
  const next = text.indexOf("{{c", body);
  const limit = next < 0 ? text.length : next;
  let depth = 0;
  for (let i = body; i < limit; i++) {
    const char = text[i];
    if (char === "{") depth++;
    else if (char === "}" && depth > 0) depth--;
    else if (char === "}" && text[i + 1] === "}") return i;
  }
  return first;
}

/**
 * Every gap in order: `{{c`, one to three digits and `::` open it, `gapEnd` closes it, and its first `::` splits the answer
 * from a hint. One pass over the text: the regex this replaces backtracked cubically on gaps that never close, so a few kilobytes
 * of `{{c1:: x` froze the import preview.
 */
function gaps(text: string): Gap[] {
  const out: Gap[] = [];
  let from = 0;
  for (;;) {
    const start = text.indexOf("{{c", from);
    if (start < 0) return out;
    let digits = start + 3;
    while (digits < start + 7 && digits < text.length && isDigit(text.charCodeAt(digits))) digits++;
    const count = digits - start - 3;
    if (count < 1 || count > 3 || !text.startsWith("::", digits)) {
      from = start + 1;
      continue;
    }
    const body = digits + 2;
    const first = text.indexOf("}}", body);
    // No `}}` after this opening means none after any later one either.
    if (first < 0) return out;
    const close = gapEnd(text, body, first);
    const inner = text.slice(body, close);
    const split = inner.indexOf("::");
    out.push({
      start,
      end: close + 2,
      number: Number(text.slice(start + 3, digits)),
      answer: split < 0 ? inner : inner.slice(0, split),
      hint: split < 0 ? null : inner.slice(split + 2),
    });
    from = close + 2;
  }
}

export function hasCloze(text: string): boolean {
  return gaps(text).length > 0;
}

/** Cloze numbers in ascending order, each once (numbers ≥ 1). */
export function clozeNumbers(text: string): number[] {
  const numbers = new Set<number>();
  for (const gap of gaps(text)) if (gap.number >= 1) numbers.add(gap.number);
  return [...numbers].sort((a, b) => a - b);
}

export function clozeSegments(text: string, active: number): ClozeSegment[] {
  const out: ClozeSegment[] = [];
  let last = 0;
  for (const gap of gaps(text)) {
    if (gap.start > last) out.push({ kind: "text", text: text.slice(last, gap.start) });
    out.push({
      kind: "gap",
      number: gap.number,
      text: gap.answer,
      hint: gap.hint?.trim() || null,
      active: gap.number === active,
    });
    last = gap.end;
  }
  if (last < text.length) out.push({ kind: "text", text: text.slice(last) });
  return out;
}

/** Each gap replaced by `fill(gap)`, the text between gaps unchanged. */
function replaceGaps(text: string, fill: (gap: Gap) => string): string {
  let out = "";
  let last = 0;
  for (const gap of gaps(text)) {
    out += text.slice(last, gap.start) + fill(gap);
    last = gap.end;
  }
  return out + text.slice(last);
}

/** The text with every gap filled in, for lists and search. */
export function clozePlain(text: string): string {
  return replaceGaps(text, (gap) => gap.answer);
}

/** Same length, gaps replaced by "x", so separators inside gaps don't count. */
export function maskClozes(text: string): string {
  return replaceGaps(text, (gap) => "x".repeat(gap.end - gap.start));
}
