/**
 * Line-level rules of the card text format: the `::` / `:::` separator, list markers and note ids.
 *
 * A separator is two colons (`:::` = with a reverse card) with a space or the line edge on at least one side, outside cloze gaps,
 * inline code and formulas (`richText/spans.ts`; two dollar prices, "Preis in $ :: 5 $", are none). `std::vector` or `fe80::1` is
 * text; four or more colons are text too.
 */
import { maskFormulas } from "../richText/spans";
import { maskClozes } from "./cloze";

export type SeparatorMatch =
  | { kind: "separator"; index: number; length: 2 | 3 }
  /** Looks like a separator but has no space next to it, so it stays text (the preview warns). */
  | { kind: "spaceless" }
  | { kind: "none" };

/** Code keeps its backticks: a formula right after it still opens (`` `code`$f$ ``). */
const mask = (line: string) =>
  maskFormulas(maskClozes(line).replace(/`([^`]*)`/g, (_, code: string) => `\`${"x".repeat(code.length)}\``));

export function findSeparator(line: string): SeparatorMatch {
  const masked = mask(line);
  let spaceless = false;
  const runs = /:{2,}/g;
  for (const run of masked.matchAll(runs)) {
    const length = run[0].length;
    if (length > 3) continue;
    const index = run.index ?? 0;
    const before = index === 0 || /\s/.test(masked.charAt(index - 1));
    const after = index + length >= masked.length || /\s/.test(masked.charAt(index + length));
    if (before || after) return { kind: "separator", index, length: length as 2 | 3 };
    spaceless = true;
  }
  return spaceless ? { kind: "spaceless" } : { kind: "none" };
}

const LIST_MARKER = /^\s*(?:[-*+]|\d+[.)])\s+/;

export function stripListMarker(text: string): string {
  return text.replace(LIST_MARKER, "");
}

const TRAILING_ID = /(?:^|\s)\^(k[0-9a-z]{6})\s*$/;

/** Splits a trailing note id (` ^k1a2b3c`) off a line. Any other `^…` stays text ("10 ^2"). */
export function splitNoteId(line: string): { text: string; id: string | null } {
  const match = TRAILING_ID.exec(line);
  if (!match) return { text: line, id: null };
  return { text: line.slice(0, match.index).trimEnd(), id: match[1] ?? null };
}

export function isHeading(line: string): string | null {
  const match = /^#{1,6}\s+(.*)$/.exec(line.trim());
  return match ? splitNoteId(match[1] ?? "").text.trim() : null;
}

export function isRule(line: string): boolean {
  return /^(?:-{3,}|\*{3,}|_{3,})$/.test(line.trim());
}

export function fenceOf(line: string): string | null {
  const match = /^(`{3,}|~{3,})/.exec(line.trim());
  return match ? (match[1] ?? null) : null;
}
