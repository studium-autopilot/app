import { describe, expect, it } from "vitest";
import { chapterText } from "./ownList";
import { contentsSuggestion, sessionSuggestion, slideSetNumber, slideSetSuggestion, suggestChapterLists, weekTableSuggestion } from "./suggest";

// Invented slides, pages and tables, shaped as PDFKit and the ILIAS reader give them.
const contentsPage = [
  "Grundlagen der Beispielökonomik",
  "Gliederung",
  "1. Einführung",
  "2. Märkte und Preise im",
  "Wettbewerb",
  "3. Kosten",
  "3.1 Fixe Kosten",
  "4. Staat",
  "Prof. Dr. Muster · Universität Beispielstadt",
  "4",
].join("\n");

describe("a contents page", () => {
  it("reads the lines under the heading, joins a wrapped title, drops the slide's furniture", () => {
    const found = contentsSuggestion([
      { title: "Folien 00 Organisatorisches", pages: ["Willkommen", "Termine und Prüfung"] },
      { title: "Folien 01 Einführung", pages: ["Titel", "Ablauf", "", contentsPage] },
    ]);
    expect(found?.label).toBe("Vorschlag aus Folien 01 Einführung, S. 4");
    expect(found?.source).toBe("aus Folien 01 Einführung, S. 4");
    expect(chapterText(found!.chapters)).toBe("1 Einführung\n2 Märkte und Preise im Wettbewerb\n3 Kosten\n  3.1 Fixe Kosten\n4 Staat");
  });

  it("needs a heading and at least three chapters", () => {
    expect(contentsSuggestion([{ title: "Folien 01", pages: ["1. Einführung\n2. Märkte\n3. Kosten"] }])).toBeNull();
    expect(contentsSuggestion([{ title: "Folien 01", pages: ["Agenda\n1. Einführung\n2. Märkte"] }])).toBeNull();
  });
});

describe("the week table on the ILIAS course page", () => {
  it("takes the topic column in order, without free weeks, exams and repeats", () => {
    const table = [
      ["Woche", "Datum", "Thema"],
      ["1", "13.10.", "Organisatorisches"],
      ["2", "20.10.", "Lineare Gleichungssysteme"],
      ["3", "27.10.", "Matrizen"],
      ["4", "03.11.", "Matrizen"],
      ["5", "10.11.", "entfällt (Dies academicus)"],
      ["6", "17.11.", "Determinanten"],
      ["7", "24.11.", "Klausur"],
    ];
    const found = weekTableSuggestion([[["Raum", "Zeit"], ["HS 9", "10 Uhr"]], table]);
    expect(found?.chapters.map((c) => c.title)).toEqual(["Lineare Gleichungssysteme", "Matrizen", "Determinanten"]);
    expect(found?.source).toBe("aus der Wochentabelle in ILIAS");
  });

  it("needs a topic column", () => {
    expect(weekTableSuggestion([[["Woche", "Datum"], ["1", "13.10."], ["2", "20.10."], ["3", "27.10."]]])).toBeNull();
  });
});

describe("numbered slide sets and sessions", () => {
  it("reads a slide set's number and leaves out exercises and bare numbers", () => {
    expect(slideSetNumber("Folien 03 Märkte.pdf")).toBe(3);
    expect(slideSetNumber("VL_12_Wachstum.pdf")).toBe(12);
    expect(slideSetNumber("03 – Kosten")).toBe(3);
    expect(slideSetNumber("Vorlesung 4")).toBe(4);
    expect(slideSetNumber("Übungsblatt 3")).toBeNull();
    expect(slideSetNumber("Lösung 3 Märkte")).toBeNull();
    expect(slideSetNumber("2026-10-12 Folien")).toBeNull();
    expect(slideSetNumber("3.pdf")).toBeNull();
  });

  it("makes a chapter of each slide set by number, with its pages", () => {
    const found = slideSetSuggestion([
      { title: "Folien 02 Märkte", pages: 31 },
      { title: "Folien 01 Einführung", pages: 18 },
      { title: "Übungsblatt 1", pages: 2 },
      { title: "Folien 03 Kosten", pages: null },
      { title: "Folien 03 Kosten (alt)", pages: 12 },
    ]);
    expect(found && chapterText(found.chapters)).toBe("1 Einführung · 18 S.\n2 Märkte · 31 S.\n3 Kosten");
    expect(slideSetSuggestion([{ title: "Folien 01 A", pages: 1 }, { title: "Folien 02 B", pages: 1 }])).toBeNull();
  });

  it("takes the sessions' topics in date order without their numbering", () => {
    const found = sessionSuggestion([
      { date: "2026-10-19", topic: "Sitzung 2: Matrizen" },
      { date: "2026-10-12", topic: "Sitzung 1: Vektoren" },
      { date: "2026-10-26", topic: "Determinanten" },
      { date: "2026-11-02", topic: "" },
    ]);
    expect(found?.chapters.map((c) => c.title)).toEqual(["Vektoren", "Matrizen", "Determinanten"]);
  });
});

describe("all suggestions", () => {
  it("best first, a repeat of a better one left out", () => {
    const sessions = ["Einführung", "Märkte", "Kosten"].map((topic, i) => ({ date: `2026-10-1${i}`, topic }));
    const files = ["Folien 01 Einführung", "Folien 02 Märkte", "Folien 03 Kosten"].map((title) => ({ title, pages: null }));
    const found = suggestChapterLists({ contents: [], tables: [], files, sessions });
    expect(found.map((s) => s.source)).toEqual(["aus den Foliensätzen"]);
    expect(suggestChapterLists({ contents: [], tables: [], files: [], sessions: [] })).toEqual([]);
  });
});
