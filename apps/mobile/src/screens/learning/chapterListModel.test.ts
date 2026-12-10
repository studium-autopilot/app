import type { ChapterList, OwnList } from "@studium-autopilot/core";
import { describe, expect, it } from "vitest";
import { removedTicked, sheetStart, startHint, textSummary, withSuggestions } from "./chapterListModel";

const central = (semester: string): ChapterList => ({
  moduleCode: "X200",
  semester,
  source: "Folien 00, S. 2",
  provisional: false,
  pastExams: null,
  chapters: [
    { key: `X200:${semester}:1`, number: "1", title: "Grundlagen", pages: 20, slides: null, url: null, lectureDate: null, interimTestDate: null, inPastExams: null, parts: [] },
  ],
});

const own = (semester: string, over: Partial<OwnList> = {}): OwnList => ({
  moduleCode: "X200",
  semester,
  chapters: [{ id: "k001", number: null, title: "Eigenes Kapitel", pages: null, minutes: 90, parts: [{ id: "k002", number: null, title: "Teil" }] }],
  source: "",
  since: null,
  active: true,
  kept: false,
  ...over,
});

describe("what the sheet starts with", () => {
  it("edits the module's own list while it applies, else the central one", () => {
    expect(sheetStart("X200", "WS 2026/27", { central: [central("WS 2026/27")], own: [own("WS 2026/27")] })).toMatchObject({
      editing: true,
      choices: [{ label: "", text: "Eigenes Kapitel · 90 Min.\n  Teil" }],
    });
    expect(sheetStart("X200", "WS 2026/27", { central: [central("WS 2026/27")], own: [own("WS 2026/27", { active: false })] })).toMatchObject({
      editing: true,
      previous: [{ id: "1", title: "Grundlagen" }],
      choices: [{ text: "1 Grundlagen · 20 S.", source: "aus der zentralen Liste" }],
    });
  });

  it("offers the module's lists of other semesters, newest first, the own one before the central one", () => {
    const start = sheetStart("X200", "WS 2027/28", { central: [central("WS 2025/26"), central("SS 2027")], own: [own("SS 2027")] });
    expect(start.editing).toBe(false);
    expect(start.choices.map((c) => [c.label, c.text.split("\n")[0]])).toEqual([
      ["Liste aus SS 2027", "Eigenes Kapitel · 90 Min."],
      ["Liste aus WS 2025/26", "1 Grundlagen · 20 S."],
    ]);
    expect(sheetStart("Y100", "WS 2027/28", { central: [central("SS 2027")], own: [] }).choices).toEqual([]);
  });
});

describe("suggestions from the device", () => {
  const found = [{ label: "Vorschlag aus den Foliensätzen", source: "aus den Foliensätzen", chapters: [{ number: "1", title: "Einführung", pages: 18, minutes: null, parts: [] }] }];

  it("come after the module's lists of other semesters, and not when the module has a list", () => {
    const earlier = sheetStart("X200", "WS 2027/28", { central: [], own: [own("SS 2027")] });
    expect(withSuggestions(earlier, found).map((c) => c.label)).toEqual(["Liste aus SS 2027", "Vorschlag aus den Foliensätzen"]);
    expect(withSuggestions(sheetStart("X200", "WS 2026/27", { central: [central("WS 2026/27")], own: [] }), found)).toHaveLength(1);
  });

  it("name what the sheet starts with in the module's row", () => {
    const none = sheetStart("X200", "WS 2027/28", { central: [], own: [] });
    expect(startHint(none, found[0], false)).toBe("Vorschlag: 1 Kapitel aus den Foliensätzen");
    expect(startHint(none, undefined, false)).toBe("Kapitel eintippen");
    // The Windows app types on a keyboard, without the touch word.
    expect(startHint(none, undefined, true)).toBe("Kapitel eingeben");
    expect(startHint(none, found[0], true)).toBe("Vorschlag: 1 Kapitel aus den Foliensätzen");
    expect(startHint(sheetStart("X200", "WS 2027/28", { central: [], own: [own("SS 2027")] }), found[0], false)).toBe("Liste aus SS 2027 übernehmen");
  });
});

describe("the line under the field", () => {
  it("counts the chapters and their time, and says what is too much", () => {
    expect(textSummary("Eins · 90 Min.\nZwei · 60 Min.").line).toBe("2 Kapitel · etwa 3 Std.");
    expect(textSummary("Eins").line).toBe("1 Kapitel · etwa 45 Min.");
    expect(textSummary("  \n").line).toBe("");
    expect(textSummary(Array.from({ length: 41 }, (_, i) => `Kapitel ${i + 1} Thema`).join("\n")).problem).toBe("Höchstens 40 Kapitel");
  });
});

describe("ticked chapters a text leaves out", () => {
  it("counts the ticked chapters whose lines are gone, not the renamed or untouched ones", () => {
    const previous = own("WS 2026/27", {
      chapters: [
        { id: "k001", number: null, title: "Eins", pages: null, minutes: null, parts: [] },
        { id: "k002", number: null, title: "Zwei", pages: null, minutes: null, parts: [] },
        { id: "k003", number: null, title: "Drei", pages: null, minutes: null, parts: [] },
      ],
    }).chapters;
    const touched = new Set(["X200:WS 2026/27:k001", "X200:WS 2026/27:k003"]);
    expect(removedTicked("X200", "WS 2026/27", previous, "Eins\nZwei\nDrei", touched)).toBe(0);
    expect(removedTicked("X200", "WS 2026/27", previous, "Zwei", touched)).toBe(2);
    // "Eins" renamed in its place keeps its chapter.
    expect(removedTicked("X200", "WS 2026/27", previous, "Einleitung\nZwei", touched)).toBe(1);
  });
});
