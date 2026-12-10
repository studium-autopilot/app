import { describe, expect, it } from "vitest";
import { correctedText, focusSnippet, foundWords, hitPages, hitsLabel, incompleteText, snippetParts, unindexedText } from "./searchText";

describe("search texts", () => {
  it("lists the pages of a hit in page order and counts the rest", () => {
    expect(hitPages([{ page: 15 }, { page: 12 }], 2)).toBe("S. 12, 15");
    expect(hitPages([{ page: 9 }, { page: 3 }, { page: 7 }, { page: 15 }, { page: 12 }], 9)).toBe("S. 3, 7, 9, 12, 15 und 4 weitere");
    expect(hitPages([], 0)).toBeNull();
  });

  it("says when the list stops before the last hit", () => {
    expect(hitsLabel(12, 0, true)).toBe("12 Treffer");
    expect(hitsLabel(50, 23, true)).toBe("Die 50 besten von 73 Treffern");
    expect(hitsLabel(50, 23, false)).toBe("Die 50 besten von mindestens 73 Treffern");
    expect(incompleteText(true)).toBeNull();
    expect(incompleteText(false)).toBe("Sehr viele Seiten passen. Ein genauerer Suchbegriff findet alle.");
  });

  it("says which word was searched instead", () => {
    expect(correctedText([{ term: "elastizitat", word: "elastizität" }])).toBe("Ergebnisse für „elastizität“ statt „elastizitat“");
    // As the documents spell the word and as it was typed, not the index's folded keys (review o1).
    const hits = [{ pages: [{ snippet: { text: "die Elastizität der Nachfrage", marks: [[4, 15]] as [number, number][] } }] }];
    expect(correctedText([{ term: "estizitat", word: "elastizitat" }], "Estizität", foundWords(hits))).toBe("Ergebnisse für „Elastizität“ statt „Estizität“");
    expect(correctedText([])).toBeNull();
  });

  it("counts the PDFs still being read", () => {
    expect(unindexedText(0)).toBeNull();
    expect(unindexedText(1)).toBe("Noch 1 Unterlage wird für die Suche gelesen.");
    expect(unindexedText(12)).toBe("Noch 12 Unterlagen werden für die Suche gelesen.");
  });

  it("cuts a snippet at its marks", () => {
    expect(snippetParts({ text: "die Elastizität der Nachfrage", marks: [[4, 15]] })).toEqual([
      { text: "die ", mark: false },
      { text: "Elastizität", mark: true },
      { text: " der Nachfrage", mark: false },
    ]);
    expect(snippetParts({ text: "Kosten und Grenzkosten", marks: [[16, 22], [0, 6]] })).toEqual([
      { text: "Kosten", mark: true },
      { text: " und Grenz", mark: false },
      { text: "kosten", mark: true },
    ]);
  });
});

describe("focusSnippet", () => {
  const marked = (text: string, word: string) => {
    const at = text.indexOf(word);
    return { text, marks: [[at, at + word.length]] as [number, number][] };
  };

  it("starts near the match at a whole word, drops the page header and every ellipsis", () => {
    const text = "…S100 Mathematische Methoden der Wirtschaftswissenschaft\nLösung Übungsblatt 3\nAufgabe 1: Bestimmen Sie die Elastizität der Nachfrage im Punkt p = 4 und deuten Sie das Ergebnis…";
    const focused = focusSnippet(marked(text, "Elastizität"));
    expect(focused.text.startsWith("Aufgabe 1:") || focused.text.startsWith("3 Aufgabe") || focused.text.startsWith("Bestimmen")).toBe(true);
    expect(focused.text).not.toContain("…");
    expect(focused.text).not.toContain("Wirtschaftswissenschaft");
    const [mark] = focused.marks;
    expect(mark && focused.text.slice(mark[0], mark[1])).toBe("Elastizität");
    expect(focused.text.length).toBeLessThanOrEqual(110);
    expect(focused.text.endsWith(" ")).toBe(false);
  });

  it("keeps a short excerpt whole and its marks where they were", () => {
    const focused = focusSnippet(marked("die Elastizität der Nachfrage", "Elastizität"));
    expect(focused).toEqual({ text: "die Elastizität der Nachfrage", marks: [[4, 15]] });
  });
});
