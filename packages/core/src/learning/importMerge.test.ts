import { describe, expect, it } from "vitest";
import { cardsOfNote } from "./cards";
import { stampEvent, createClock } from "./clock";
import { planImport, type ExistingNote } from "./importMerge";
import { parseCardText } from "./parseText";
import { parseTsv } from "./parseTsv";
import { replay } from "./replay";

/** A tag of zeros: these tests read ids, not what keeps two devices' ids apart. */
const noTag = () => 0;

describe("TSV import (Anki, Quizlet)", () => {
  it("reads Quizlet's term<TAB>definition rows", () => {
    const r = parseTsv("Angebot\tsupply\nNachfrage\tdemand\n\nPreis\t\n");
    expect(r.notes.map((n) => [n.kind, n.front, n.back, n.sourceKey])).toEqual([
      ["basic", "Angebot", "supply", null],
      ["basic", "Nachfrage", "demand", null],
    ]);
    expect(r.warnings).toEqual([{ code: "emptyRow", line: 3 }, { code: "missingBack", line: 4 }]);
  });

  it("reads Anki's export with header, guid and note type columns, HTML and quoted fields", () => {
    const text = [
      "#separator:tab",
      "#html:true",
      "#guid column:1",
      "#notetype column:2",
      "#deck column:3",
      'a1B2c3\tBasic\tX100\tWhat is <b>GDP</b>?\tGross domestic<br>product &amp; more',
      'q9:Z,\tBasic (and reversed card)\tX100\t"Tab\there"\t"Line 1',
      'Line 2 with ""quotes"""',
      "z7\tCloze\tX100\tThe {{c1::cost}} rises <img src=\"x.png\">\tExtra",
    ].join("\n");
    const r = parseTsv(text);
    expect(r.notes.map((n) => [n.kind, n.front, n.back, n.sourceKey, n.line])).toEqual([
      ["basic", "What is GDP?", "Gross domestic\nproduct & more", "anki:a1B2c3", 6],
      ["reversed", "Tab here", 'Line 1\nLine 2 with "quotes"', "anki:q9:Z,", 7],
      ["cloze", "The {{c1::cost}} rises", "Extra", "anki:z7", 9],
    ]);
    expect(r.warnings).toEqual([{ code: "mediaDropped", line: 9 }]);
  });

  it("treats a stray quote as text and honours other separators", () => {
    expect(parseTsv('"Hello" she said\tGreeting').notes.map((n) => n.front)).toEqual(['"Hello" she said']);
    expect(parseTsv("#separator:semicolon\nA;B").notes.map((n) => [n.front, n.back])).toEqual([["A", "B"]]);
    expect(parseTsv("")).toEqual({ notes: [], warnings: [] });
  });
});

describe("import merge", () => {
  const existing: ExistingNote[] = [
    { id: "k000001", kind: "basic", front: "Q1", back: "A1", chapter: null, position: 0, sourceKey: null },
    { id: "k000002", kind: "reversed", front: "Q2", back: "A2", chapter: "Ch", position: 1, sourceKey: null },
    { id: "k000003", kind: "basic", front: "Old card", back: "stays", chapter: null, position: 2, sourceKey: null },
    { id: "k000004", kind: "basic", front: "From Anki", back: "x", chapter: null, position: 3, sourceKey: "anki:g1" },
  ];
  let n = 0;
  const newId = () => `k9${String(++n).padStart(5, "0")}`;

  it("updates by id, source key or question text, adds the rest, never deletes", () => {
    const incoming = [
      { kind: "basic" as const, front: "Q1", back: "A1 corrected", id: "k000001", chapter: null },
      { kind: "basic" as const, front: "q2", back: "A2", id: null, chapter: "Ch" },
      { kind: "basic" as const, front: "Renamed in Anki", back: "x", id: null, sourceKey: "anki:g1", chapter: null },
      { kind: "basic" as const, front: "Brand new", back: "N", id: null, chapter: null },
      { kind: "basic" as const, front: "From the plugin", back: "P", id: "k0000aa", chapter: null },
    ];
    const plan = planImport(existing, incoming, newId);
    // By id, by question text (the reversed note becomes basic), by Anki guid; k000003 isn't in the import and stays as it is.
    expect(plan.update.map((u) => [u.id, u.kind, u.back])).toEqual([
      ["k000001", "basic", "A1 corrected"],
      ["k000002", "basic", "A2"],
      ["k000004", "basic", "x"],
    ]);
    expect(plan.add.map((a) => [a.id, a.front, a.position])).toEqual([["k900001", "Brand new", 4], ["k0000aa", "From the plugin", 5]]);
    expect(plan.unchanged).toBe(0);
  });

  it("re-importing the same text changes nothing; foreign ids get a new id", () => {
    const parsed = parseCardText("Q1 :: A1 ^k000001\n\nOther :: card ^k0000ff").notes;
    const plan = planImport(existing, parsed, newId, (id) => id === "k0000ff");
    expect(plan.unchanged).toBe(1);
    expect(plan.add[0]?.id).toMatch(/^k9/);
  });

  it("keeps the learning history: a corrected answer keeps the note id, so its cards keep their state", () => {
    const clock = createClock("ipad");
    const rated = stampEvent(clock, Date.UTC(2026, 10, 2, 9), { kind: "rate", cardId: "k000001", rating: 4, durationMs: 3000 }, noTag);
    const before = replay([rated.event]).states.get("k000001");
    const plan = planImport(existing, parseCardText("Q1 :: A1, now with more detail").notes, newId);
    expect(plan.update[0]?.id).toBe("k000001");
    const cardIds = cardsOfNote(plan.update[0]!).map((c) => c.id);
    expect(cardIds).toEqual(["k000001"]);
    expect(replay([rated.event]).states.get(cardIds[0]!)).toEqual(before);
    expect(before?.phase).toBe("review");
  });

  it("matches each existing note at most once", () => {
    const twice = [
      { kind: "basic" as const, front: "Q1", back: "first", id: null, chapter: null },
      { kind: "basic" as const, front: "Q1", back: "second", id: null, chapter: null },
    ];
    const plan = planImport(existing, twice, newId);
    expect(plan.update.map((u) => u.back)).toEqual(["first"]);
    expect(plan.add.map((a) => a.back)).toEqual(["second"]);
  });
});
