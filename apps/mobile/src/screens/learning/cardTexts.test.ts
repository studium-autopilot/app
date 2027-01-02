import { describe, expect, it, vi } from "vitest";
vi.mock("react-native", async () => (await import("../../ui/testing/rnMocks")).rnMocks.reactNative);
vi.mock("react-native-safe-area-context", async () => (await import("../../ui/testing/rnMocks")).rnMocks.safeArea);
vi.mock("expo-symbols", async () => (await import("../../ui/testing/rnMocks")).rnMocks.expoSymbols);
vi.mock("expo-haptics", async () => (await import("../../ui/testing/rnMocks")).rnMocks.expoHaptics);
vi.mock("expo-router", async () => (await import("../../ui/testing/rnMocks")).rnMocks.expoRouter);
vi.mock("expo-router/react-navigation", () => ({ useHeaderHeight: () => 0 }));
vi.mock("expo-font", () => ({ useFonts: () => [true, null] }));

import { cardFace } from "@studium-autopilot/core";
import { faceText } from "./CardFaceView";
import { noteMeta, noteTitle } from "./cardText";
import { historyDayText, sessionMinutes, todayLine } from "./cardStatsModel";
import { firstCards, hasSearch, matchingNotes } from "./deckSearch";
import { deckExamText } from "./deckExamText";
import { examPaceText, memoryText, overTotal, pathText } from "./optionsText";
import { doneHead, doneLines, moreLabel, type DoneContext } from "./sessionText";

const plain = (text: string) => text.replace(/[\u00a0\u2060]/g, (c) => (c === "\u00a0" ? " " : ""));
const note = (front: string, back = "", chapter: string | null = null) => ({
  kind: "basic" as const,
  front,
  back,
  chapter,
});

describe("a card in words", () => {
  it("reads its question and, once open, its answer to a screen reader", () => {
    const face = cardFace({ kind: "basic", front: "Mittelwert", back: "$\\frac{1}{n}\\sum x_i$" }, 0);
    expect(faceText(face, false)).toBe("Mittelwert");
    expect(faceText(face, true)).toBe("Mittelwert. Antwort: 1/n ∑ xᵢ");
    const gap = cardFace({ kind: "cloze", front: "Die {{c1::Bilanz}} zeigt $x$", back: "HGB" }, 1);
    expect(faceText(gap, false)).toBe("Die Lücke zeigt x");
    expect(faceText(gap, true)).toBe("Die Bilanz zeigt x. Zusatz: HGB");
  });

  it("writes formulas on a list's line", () => {
    expect(noteTitle({ kind: "cloze", front: "Es gilt {{c1::$a \\neq 0$}}" })).toBe("Es gilt a ≠ 0");
    expect(plain(noteMeta({ kind: "reversed", back: "$x^2$" }))).toBe("beidseitig · x²");
  });
});

describe("the switch for the exam", () => {
  it("promises no more new cards where a limit is 0", () => {
    const text = (examPace: boolean, newPerModule: number, newTotal: number) =>
      examPaceText({ examPace, newPerModule, newTotal });
    expect(text(true, 20, 20)).toContain("kommen mehr neue Karten");
    for (const none of [text(true, 0, 20), text(true, 20, 0)]) expect(none).toContain("keine neuen Karten");
    expect(text(false, 0, 20)).toContain("nach dem Limit");
  });
});

describe("a deck's search", () => {
  it("finds every word on either side or in the chapter, formulas as shown", () => {
    const notes = [note("Mittelwert", "$\\bar{x}$", "Lage"), note("Varianz", "$s^2$", "Streuung")];
    expect(matchingNotes(notes, " ")).toBe(notes);
    expect(matchingNotes(notes, "s²").map((n) => n.front)).toEqual(["Varianz"]);
    expect(matchingNotes(notes, "lage MITTEL").map((n) => n.front)).toEqual(["Mittelwert"]);
    expect(matchingNotes(notes, "lage varianz")).toEqual([]);
  });

  it("keeps the search while something is searched, also when a sync leaves too few cards for one", () => {
    expect([hasSearch(12, ""), hasSearch(11, "lage"), hasSearch(11, "")]).toEqual([true, true, false]);
  });

  it("cuts the first rows across chapters", () => {
    const chapters = [
      { chapter: "A", notes: [1, 2] },
      { chapter: "B", notes: [3, 4] },
      { chapter: "C", notes: [5] },
    ];
    expect(firstCards(chapters, 3)).toEqual([
      { chapter: "A", notes: [1, 2] },
      { chapter: "B", notes: [3] },
    ]);
  });
});

describe("what a session and the statistics say", () => {
  const context: DoneContext = {
    scope: "all",
    now: 0,
    today: "2026-11-16",
    goalReached: false,
    elsewhere: 0,
    next: { date: "2026-11-17", count: 12 },
  };
  const done = {
    mode: "learn" as const,
    done: 12,
    waiting: null,
    forgotten: 0,
    summary: { answers: 16, correct: 14, timeMs: 6 * 60_000, learnt: 1 },
  };

  it("ends with what was done and when it goes on", () => {
    expect(doneHead(done, "all")).toBe("Fertig für heute.");
    expect(doneLines(done, context).map(plain)).toEqual([
      "12 Karten gelernt · 88 % gewusst · 6 Min.",
      "1 Karte sitzt jetzt und kommt nur noch beim Abfragen.",
      "Weiter geht es morgen mit 12 Karten.",
    ]);
  });

  it("never calls the day done while another deck still waits", () => {
    expect(doneHead(done, "deck")).toBe("Dieser Stapel ist fertig für heute.");
    expect(plain(doneLines(done, { ...context, scope: "deck", elsewhere: 3 }).at(-1)!)).toBe(
      "In anderen Stapeln warten heute noch 3 Karten.",
    );
  });

  it("speaks of practising after Üben, with cards and without", () => {
    const practice = { ...done, mode: "practice" as const };
    expect([doneHead(practice, "deck"), ...doneLines(practice, context).map(plain)]).toEqual([
      "Fertig geübt.",
      "12 Karten geübt · 14 gleich gewusst",
    ]);
    expect(doneHead({ ...practice, done: 0 }, "deck")).toBe("Keine Karten zum Üben.");
    expect(plain(moreLabel({ kind: "check", count: 20 }))).toBe("Noch 20 abfragen");
  });

  it("counts cards, not answers, and names the day the next ones come", () => {
    const day = { cards: 2, reviews: 5, correct: 4, newCards: 1, ms: 60_000 };
    expect(plain(historyDayText(day, "2026-11-16", "2026-11-16"))).toBe("heute: 2 Karten · 80 % gewusst · 1 Min.");
    const nothing = { new: 0, learning: 0, review: 0 };
    expect(plain(todayLine(nothing, { date: "2026-11-19", count: 5 }, "2026-11-16", 0).text)).toBe(
      "Do 19.11. mit 5 Karten",
    );
    expect(todayLine(nothing, null, "2026-11-16", 0).text).toBe("frühestens in einer Woche");
    // Ten new cards through two steps are twenty answers of eight seconds.
    expect(sessionMinutes({ ...nothing, new: 10 }, [], 2)).toBe(3);
  });

  it("says what the options mean", () => {
    expect(pathText([2, 7])).toBe("Immer „Gut“: nach 2 und 7 Tagen wieder, dann gelernt");
    expect(pathText([1])).toBe("Immer „Gut“: nach 1 Tag wieder, dann gelernt");
    expect(pathText([1, 2, 4])).toBe("Immer „Gut“: nach 1, 2 und 4 Tagen wieder, dann gelernt");
    expect(overTotal(50, 20)).toBe("Höchstens 20, so viele sind es insgesamt");
    expect(overTotal(20, 20)).toBeUndefined();
  });

  it("draws a conclusion about the student's memory only from enough answers", () => {
    const own = "Die Abstände passen sich von selbst an dein Gedächtnis an";
    const text = (answers: number, pace: "sooner" | "usual" | "later") => plain(memoryText({ answers, pace }));
    expect(text(0, "usual")).toBe(`${own}, sobald du Karten an einem zweiten Tag wiederholst.`);
    expect(text(1, "sooner")).toBe(`${own}. Bisher zählt dafür 1 Wiederholung.`);
    expect(text(340, "sooner")).toBe(
      `${own}. Nach 340 Wiederholungen: neue Karten kommen bei dir etwas früher wieder.`,
    );
  });

  it("says when the exam is, and what it changes for the cards", () => {
    const today = "2026-12-28";
    const ahead = { over: false, date: "2027-02-08", estimated: false, newPerDay: null, tooMany: false } as const;
    const text = (exam: Parameters<typeof deckExamText>[0]) => plain(deckExamText(exam, 20, today));
    expect(text(ahead)).toBe("Prüfung am Mo 08.02., in 42 Tagen.");
    expect(text({ ...ahead, estimated: true })).toBe("Prüfung voraussichtlich ab Mo 08.02., in 42 Tagen.");
    expect(text({ ...ahead, date: today })).toBe("Prüfung heute.");
    expect(text({ ...ahead, newPerDay: 27 })).toBe(
      "Prüfung am Mo 08.02., in 42 Tagen. Damit du vorher alle Karten siehst, kommen 27 neue am Tag statt 20.",
    );
    expect(text({ ...ahead, newPerDay: 40, tooMany: true })).toContain("trotzdem siehst du nicht mehr alle");
    expect(plain(deckExamText({ ...ahead, tooMany: true }, 75, today))).toBe(
      "Prüfung am Mo 08.02., in 42 Tagen. Auch mit 75 neuen Karten am Tag siehst du bis dahin nicht mehr alle.",
    );
    expect(text({ over: true, date: "2026-12-21" })).toBe("Die Prüfung am Mo 21.12. ist vorbei.");
    expect(text({ over: true, date: null })).toBe("Das Modul ist abgeschlossen.");
  });
});
