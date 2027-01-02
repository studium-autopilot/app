import { describe, expect, it } from "vitest";
import { planImport, type ExistingNote } from "./importMerge";
import { parseCardText } from "./parseText";
import { parseTsv } from "./parseTsv";

describe("TSV import and merge", () => {
  it("parses Quizlet and Anki TSV exports with headers, HTML, and quotes", () => {
    const q = parseTsv("Angebot\tsupply\n\nPreis\t\n");
    expect(q.notes.map((n) => [n.front, n.back])).toEqual([["Angebot", "supply"]]);
    expect(q.warnings).toEqual([
      { code: "emptyRow", line: 2 },
      { code: "missingBack", line: 3 },
    ]);

    const anki = [
      "#separator:tab",
      "#html:true",
      "#guid column:1",
      "#notetype column:2",
      "#deck column:3",
      "a1B2\tBasic\tX100\tWhat is <b>GDP</b>?\tGross<br>product &amp; more",
      'z7\tCloze\tX100\tThe {{c1::cost}} <img src="x.png">\tExtra',
    ].join("\n");
    const r = parseTsv(anki);
    expect(r.notes.map((n) => [n.kind, n.front, n.back, n.sourceKey])).toEqual([
      ["basic", "What is GDP?", "Gross\nproduct & more", "anki:a1B2"],
      ["cloze", "The {{c1::cost}}", "Extra", "anki:z7"],
    ]);
    expect(r.warnings).toEqual([{ code: "mediaDropped", line: 7 }]);
  });

  it("merges by id, source key or question text, preserves existing ids, and never deletes", () => {
    const existing: ExistingNote[] = [
      { id: "k000001", kind: "basic", front: "Q1", back: "A1", chapter: null, position: 0, sourceKey: null },
      { id: "k000002", kind: "reversed", front: "Q2", back: "A2", chapter: "Ch", position: 1, sourceKey: null },
      { id: "k000003", kind: "basic", front: "Old", back: "stays", chapter: null, position: 2, sourceKey: null },
      { id: "k000004", kind: "basic", front: "Anki", back: "x", chapter: null, position: 3, sourceKey: "anki:g1" },
    ];
    let n = 0;
    const newId = () => `k9${String(++n).padStart(5, "0")}`;
    const plan = planImport(
      existing,
      [
        { kind: "basic", front: "Q1", back: "A1 fixed", id: "k000001", chapter: null },
        { kind: "basic", front: "q2", back: "A2", id: null, chapter: "Ch" },
        { kind: "basic", front: "Renamed", back: "x", id: null, sourceKey: "anki:g1", chapter: null },
        { kind: "basic", front: "New", back: "N", id: null, chapter: null },
      ],
      newId,
    );
    expect(plan.update.map((u) => [u.id, u.back])).toEqual([
      ["k000001", "A1 fixed"],
      ["k000002", "A2"],
      ["k000004", "x"],
    ]);
    expect(plan.add.map((a) => [a.id, a.front, a.position])).toEqual([["k900001", "New", 4]]);

    const same = planImport(
      existing,
      parseCardText("Q1 :: A1 ^k000001\n\nOther :: card ^k0000ff").notes,
      newId,
      (id) => id === "k0000ff",
    );
    expect(same.unchanged).toBe(1);
    expect(same.add[0]?.id).toMatch(/^k9/);
  });

  it("reads a German CSV, umlauts written as HTML, and Anki's sub-decks as chapters", () => {
    expect(parseTsv('Preis;Geld für ein Gut\n"Soll; Haben";Konto', ";").notes.map((n) => [n.front, n.back])).toEqual([
      ["Preis", "Geld für ein Gut"],
      ["Soll; Haben", "Konto"],
    ]);
    const anki =
      "#separator:tab\n#html:true\n#deck column:1\nStatistik::Kapitel 2\tGr&ouml;&szlig;e &Uuml;&nbsp;a\t&sigma;\nStatistik\tB\tC";
    expect(parseTsv(anki).notes.map((n) => [n.front, n.back, n.chapter])).toEqual([
      ["Größe Ü a", "σ", "Kapitel 2"],
      ["B", "C", null],
    ]);
  });

  it("never takes another program's guid for a note of the app", () => {
    const own = { id: "k000001", kind: "basic", front: "Bilanz", back: "Stand", chapter: null, position: 0 } as const;
    const file = "#separator:tab\n#guid column:1\nk000001\tMedian\tMitte";
    const { notes } = parseTsv(file);
    expect(notes).toMatchObject([{ id: null, sourceKey: "anki:k000001" }]);
    const plan = planImport([{ ...own, sourceKey: null }], notes, () => "k000002");
    expect([plan.add.length, plan.update.length]).toEqual([1, 0]);
    expect(parseTsv(`#app:Studium Autopilot\n${file}`).notes).toMatchObject([{ id: "k000001" }]);
  });

  it("tells entity names by their case, and leaves an unknown one as typed", () => {
    const html =
      "#separator:tab\n#html:true\n&Gamma;(&alpha;)\t&Sigma; &sigma;\n&Eacute;tat &AMP; &Ouml;l\tR&D; &foo; &toString;";
    expect(parseTsv(html).notes.map((n) => [n.front, n.back])).toEqual([
      ["Γ(α)", "Σ σ"],
      ["État & Öl", "R&D; &foo; &toString;"],
    ]);
  });
});
