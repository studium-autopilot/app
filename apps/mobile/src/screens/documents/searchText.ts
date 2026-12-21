import type { DocumentSearch } from "../../state/documents";
import { count, pageRanges } from "../../ui/text";

type Found = Extract<DocumentSearch, { kind: "ok" }>;
type Snippet = Found["hits"][number]["pages"][number]["snippet"];

/** "S. 12, 15": the best pages a file was found on, in page order, and how many more were found ("und 4 weitere"). */
export function hitPages(pages: readonly { page: number }[], pageCount: number): string | null {
  if (!pages.length) return null;
  const shown = pageRanges(
    pages
      .map((p) => p.page)
      .sort((a, b) => a - b)
      .map((page) => [page, page] as const),
  );
  const more = pageCount - pages.length;
  return more > 0 ? `${shown} und ${more} weitere` : shown;
}

/** "12 Treffer", or "Die 50 besten von 73 Treffern" when the list stops before the end; a stopped search counts at least that many. */
export function hitsLabel(shown: number, more: number, complete: boolean): string {
  if (more <= 0) return `${shown} Treffer`;
  return `Die ${shown} besten von ${complete ? "" : "mindestens "}${count(shown + more, "Treffer", "Treffern")}`;
}

/** When the search stopped at its page limit, so the counts are lower bounds. */
export function incompleteText(complete: boolean): string | null {
  return complete ? null : "Sehr viele Seiten passen. Ein genauerer Suchbegriff findet alle.";
}

/** "Ergebnisse für „elastizität“ statt „elastizitat“" when a word occurs nowhere and a near one was searched instead. */
/** The search's key of a word: lower case, without accents ("Elastizität" → "elastizitat"), as the index folds it. */
const fold = (word: string) => word.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

/**
 * "Ergebnisse für „Elastizität“ statt „Elastizitat“": the word as the documents spell it (a found word in the hits' excerpts)
 * and the term as it was typed; the index's folded keys only where neither shows (review o1: "„elastizitat“ statt
 * „estizitat“" read as the app misspelling).
 */
export function correctedText(corrected: Found["corrected"], typed = "", found: readonly string[] = []): string | null {
  if (!corrected.length) return null;
  const typedWords = typed.split(/\s+/).filter(Boolean);
  const spelled = (key: string, words: readonly string[]) => words.find((word) => fold(word) === fold(key)) ?? key;
  return `Ergebnisse für ${corrected.map((c) => `„${spelled(c.word, found)}“ statt „${spelled(c.term, typedWords)}“`).join(", ")}`;
}

/** The words the hits' excerpts mark, as the documents spell them. */
export function foundWords(hits: readonly { pages: readonly { snippet: Snippet }[] }[]): string[] {
  return hits.flatMap((hit) =>
    hit.pages.flatMap((page) => page.snippet.marks.map(([start, end]) => page.snippet.text.slice(start, end))),
  );
}

/** Downloaded PDFs whose pages can't be found yet. */
export function unindexedText(unindexed: number): string | null {
  if (unindexed <= 0) return null;
  return `Noch ${count(unindexed, "Unterlage wird", "Unterlagen werden")} für die Suche gelesen.`;
}

/** The snippet cut at its marks, so the found words can stand out. */
export function snippetParts(snippet: Snippet): { text: string; mark: boolean }[] {
  const parts: { text: string; mark: boolean }[] = [];
  let at = 0;
  for (const [start, end] of [...snippet.marks].sort((a, b) => a[0] - b[0])) {
    if (start < at) continue;
    if (start > at) parts.push({ text: snippet.text.slice(at, start), mark: false });
    parts.push({ text: snippet.text.slice(start, end), mark: true });
    at = end;
  }
  if (at < snippet.text.length) parts.push({ text: snippet.text.slice(at), mark: false });
  return parts;
}

/** Characters of the excerpt before the first match, and in all: about two lines of small text on an iPhone. */
const BEFORE = 36;
const LENGTH = 110;

/**
 * The excerpt of a hit centred on its first match (review s1: a hit that doesn't show why it matched reads as wrong): the index's
 * window has a fixed length from wherever its best words start, often the page's header ("S100 Mathematische Methoden der
 * Wirtschaftswissenschaft") with the match beyond two lines. Line breaks become spaces; the excerpt starts and ends at whole
 * words and without "…" (the index's ellipses go); the marks move with it.
 */
export function focusSnippet(snippet: Snippet): Snippet {
  // Flatten whitespace and drop ellipses, keeping where each kept character came from.
  let text = "";
  const from: number[] = [];
  for (let i = 0; i < snippet.text.length; i++) {
    const char = snippet.text[i] ?? "";
    if (char === "…") continue;
    const space = /\s/.test(char);
    if (space && (text === "" || text.endsWith(" "))) continue;
    text += space ? " " : char;
    from.push(i);
  }
  const to = (index: number) => {
    const at = from.findIndex((origin) => origin >= index);
    return at < 0 ? text.length : at;
  };
  const marks = snippet.marks
    .map(([start, end]) => [to(start), to(end)] as [number, number])
    .filter(([start, end]) => end > start);
  const first = Math.min(...marks.map(([start]) => start), text.length);
  let start = Math.max(0, first - BEFORE);
  if (start > 0) {
    const space = text.indexOf(" ", start - 1);
    start = space >= 0 && space < first ? space + 1 : first;
  }
  let end = Math.min(text.length, start + LENGTH);
  const lastMark = Math.max(0, ...marks.filter(([s]) => s < end).map(([, e]) => e));
  if (end < text.length) {
    const space = text.lastIndexOf(" ", end);
    end = space > Math.max(start, lastMark) ? space : Math.max(end, lastMark);
  }
  const shown = text.slice(start, end).trim();
  const lead = text.slice(start, end).length - text.slice(start, end).trimStart().length;
  return {
    text: shown,
    marks: marks
      .filter(([s, e]) => s >= start && e <= end)
      .map(([s, e]) => [s - start - lead, e - start - lead] as [number, number]),
  };
}
