import type { LineRun, LinkTarget, PageBlock } from "@studium-autopilot/uni";
import { describe, expect, it } from "vitest";
import type { CoursePage } from "../../state/documents";
import { besideDate, cellDates, cellRuns, joinRuns, keptDetails, rowRuns, topicLines, weekDigest, weekRows, type WeekDigest } from "./courseWeek";

const rooms: PageBlock = { kind: "table", rows: [[["Raum"]], [["HS 21"]]] };
const plan: PageBlock = {
  kind: "table",
  rows: [
    [["Woche"], ["Datum"], ["Thema"]],
    [["4"], ["03.11.2026"], ["Nachfrage"]],
    [["5"], ["10.11.2026"], ["Elastizität", null]],
    [["6"], ["17.11.2026"], []],
  ],
};
const at = (table: number, row: number, cell = 1, from = "2026-11-10", to = from) => ({ table, row, cell, from, to }) as CoursePage["thisWeek"][number];
const page = (thisWeek: CoursePage["thisWeek"]): CoursePage => ({
  folderId: "f1",
  moduleCode: null,
  courseName: "",
  iliasUrl: null,
  blocks: [{ kind: "paragraph", lines: ["Willkommen"] }, { kind: "box", blocks: [rooms] }, plan],
  thisWeek,
  change: null,
});

const timms: LinkTarget = { kind: "web", url: "https://timms.example.org/tp/6" };
/** The runs as drawn, the no-break space before each "·" as a plain one. */
const drawn = (runs: readonly LineRun[]) => runs.map((run) => run.text).join("").replace(/\u00a0/g, " ");
/** The digest with each detail as its text. */
const said = (rows: readonly WeekDigest[]) => rows.map((row) => ({ ...row, details: row.details.map(drawn) }));

describe("Diese Woche", () => {
  it("finds the rows by the table's number in reading order, a table in a box counting first", () => {
    const rows = weekRows(page([at(1, 2)]));
    expect(rows.get(plan)).toEqual(new Set([2]));
    expect(rows.get(rooms)).toBeUndefined();
  });

  it("says a row as its date, the topic under its column's head and the rest after theirs, without the week's number", () => {
    const lecture: PageBlock = {
      kind: "table",
      rows: [
        [["Woche"], ["Datum"], ["Vorlesung"], ["Lab"]],
        [["5"], ["Woche 09.11.26"], ["Lagemaße. Streuung und Schiefe."], ["Drittes Batch verfügbar"]],
      ],
    };
    const exercise: PageBlock = {
      kind: "table",
      rows: [
        [["Woche"], ["Datum"], ["Themen"], ["Sternchenaufgaben"], ["Tutorium"], [""]],
        [["4"], ["09.11. - 14.11."], ["Mittelwert und Median"], ["Aufgabe 2.j"], ["Blatt 3"], ["bis 13.11.2026"]],
      ],
    };
    const both: CoursePage = { ...page([]), blocks: [lecture, exercise], thisWeek: [at(0, 1, 1, "2026-11-09"), at(1, 1, 1, "2026-11-09", "2026-11-14")] };
    expect(said(weekDigest(both, "2026-11-12"))).toEqual([
      { key: "0-1", from: "2026-11-09", to: "2026-11-09", column: "Vorlesung", topic: "Lagemaße. Streuung und Schiefe.", details: ["Lab: Drittes Batch verfügbar"] },
      { key: "1-1", from: "2026-11-09", to: "2026-11-14", column: "Themen", topic: "Mittelwert und Median", details: ["Sternchenaufgaben: Aufgabe 2.j", "Tutorium: Blatt 3", "bis Fr 13.11."] },
    ]);
  });

  it("keeps a number that is content, takes a cut password as the note, and skips a row with nothing but its date", () => {
    expect(said(weekDigest(page([at(1, 2)]), "2026-11-12"))).toEqual([
      { key: "1-2", from: "2026-11-10", to: "2026-11-10", column: "Thema", topic: "Elastizität (Passwort steht in ILIAS)", details: [] },
    ]);
    expect(weekDigest(page([at(1, 3)]), "2026-11-12")).toEqual([]);
    const sheets: CoursePage = { ...page([at(0, 1, 0)]), blocks: [{ kind: "table", rows: [[["Datum"], ["Blatt"]], [["10.11."], ["3"]]] }] };
    expect(weekDigest(sheets, "2026-11-12")[0]?.topic).toBe("3");
  });

  it("keeps what a teacher wrote beside the date, as the topic when the row says nothing else", () => {
    const plan: PageBlock = {
      kind: "table",
      rows: [
        [["Woche"], ["Datum"], ["Thema"]],
        [["6"], ["16.11. entfällt"], []],
        [["7"], ["Woche 23.11.26 (Dies academicus)"], ["Regression"]],
      ],
    };
    const both: CoursePage = { ...page([]), blocks: [plan], thisWeek: [at(0, 1), at(0, 2)] };
    expect(said(weekDigest(both, "2026-11-12")).map(({ topic, column, details }) => ({ topic, column, details }))).toEqual([
      { topic: "entfällt", column: null, details: [] },
      { topic: "Regression", column: "Thema", details: ["Dies academicus"] },
    ]);
    expect(besideDate("09.11. - 14.11.")).toBe("");
    expect(besideDate("Woche 09.11.26")).toBe("");
    expect(besideDate("KW 46: 09.11.–13.11., Raum HS 21")).toBe("Raum HS 21");
  });

  it("keeps a linked cell's link in its detail, after the column's head, and joins the details with plain separators", () => {
    const linked: PageBlock = {
      kind: "table",
      rows: [
        [["Datum"], ["Vorlesung"], ["Übung"], ["Video"]],
        [["24.11.2026"], ["Multivariate Funktionen"], ["Blatt 6 bis 01.12.2026"], ["Aufzeichnung"]],
      ],
      links: [[[], [], [], []], [[], [], [], [{ line: 0, start: 0, end: 12, target: timms }]]],
    };
    const [row] = weekDigest({ ...page([at(0, 1, 0, "2026-11-24")]), blocks: [linked] }, "2026-11-24");
    expect(row?.topic).toBe("Multivariate Funktionen");
    expect(row?.details).toEqual([
      [{ text: "Übung: ", target: null }, { text: "Blatt 6 bis Di 01.12.", target: null }],
      [{ text: "Video: ", target: null }, { text: "Aufzeichnung", target: timms }],
    ]);
    expect(joinRuns(row?.details ?? [])).toEqual([
      { text: "Übung: ", target: null },
      { text: "Blatt 6 bis Di 01.12.", target: null },
      { text: "\u00a0· ", target: null },
      { text: "Video: ", target: null },
      { text: "Aufzeichnung", target: timms },
    ]);
  });

  it("keeps a short detail on one line and lets a long one break after its head, judged on the detail's whole text", () => {
    const heads: PageBlock = {
      kind: "table",
      rows: [
        [["Datum"], ["Vorlesung"], ["Übung"], ["Vorlesungsaufzeichnung"]],
        [["24.11.2026"], ["Multivariate Funktionen"], ["Blatt 6"], ["Aufzeichnung"]],
      ],
      links: [[[], [], [], []], [[], [], [], [{ line: 0, start: 0, end: 12, target: timms }]]],
    };
    const [row] = weekDigest({ ...page([at(0, 1, 0, "2026-11-24")]), blocks: [heads] }, "2026-11-24");
    expect(keptDetails(row?.details ?? [])).toEqual([
      [{ text: "Übung: ", target: null }, { text: "Blatt 6", target: null }],
      // 36 letters: the space after the head stays a break, and the link keeps its name for the tap.
      [{ text: "Vorlesungsaufzeichnung: ", target: null }, { text: "Aufzeichnung", target: timms }],
    ]);
  });

  it("keeps a detail whole only where it fits the line it is set in (large text on a phone)", () => {
    const tutorial = [[{ text: "Tutorium: ", target: null }, { text: "Übungsblatt 5", target: null }]];
    // At twice the size a 320 pt phone's line is narrower than the detail: it breaks after the head, the number stays.
    expect(keptDetails(tutorial, { width: 200, size: 26 })).toEqual([[{ text: "Tutorium: ", target: null }, { text: "Übungsblatt\u00a05", target: null }]]);
    expect(keptDetails(tutorial, { width: 600, size: 13 })).toEqual(keptDetails(tutorial));
  });

  it("skips what the page doesn't have", () => {
    expect(weekDigest(page([at(5, 1)]), "2026-11-12")).toEqual([]);
    expect(weekRows(page([at(5, 1)])).size).toBe(0);
  });

  it("splits a long topic after its first sentence and keeps a short one whole", () => {
    const long = "Lagemaße zur Beschreibung von Verteilungen. Schiefe und Wölbung, Momente zentriert und unzentriert, Standardisieren.";
    expect(topicLines(long)).toEqual({ title: "Lagemaße zur Beschreibung von Verteilungen", rest: "Schiefe und Wölbung, Momente zentriert und unzentriert, Standardisieren." });
    expect(topicLines("Mittelwert. Median.")).toEqual({ title: "Mittelwert. Median.", rest: "" });
    const noEnd = "x".repeat(120);
    expect(topicLines(noEnd)).toEqual({ title: noEnd, rest: "" });
  });
});

describe("rowRuns", () => {
  const cell = (head: string, text: string) => ({ head, runs: text ? [{ text, target: null }] : [] });

  it("joins a row's filled cells and names a bare number by its column", () => {
    const cells = [cell("Woche", "6"), cell("Datum", "16.11.2026"), cell("Thema", "Integrale"), cell("Übung", ""), cell("Blatt", "Blatt 5")];
    expect(drawn(rowRuns(cells, "2026-11-12"))).toBe("Woche 6 · Mo 16.11. · Integrale · Blatt 5");
    expect(drawn(rowRuns([cell("", "6")], "2026-11-12"))).toBe("6");
  });

  it("keeps a cell's links as runs of their own, the separator in front of them plain", () => {
    const video = { head: "Video", runs: [{ text: "Aufzeichnung", target: timms }] };
    expect(rowRuns([cell("Woche", "6"), cell("Thema", "Integrale"), video], "2026-11-12").slice(-2)).toEqual([
      { text: "\u00a0· ", target: null },
      { text: "Aufzeichnung", target: timms },
    ]);
  });
});

describe("cellRuns", () => {
  it("joins a cell's lines with spaces, its links in place and a cut-out password as its note", () => {
    const runs = cellRuns(["Teil 1 / Teil 2", null], [{ line: 0, start: 7, end: 15, target: timms }]);
    expect(runs).toEqual([
      { text: "Teil 1 ", target: null },
      { text: "/ Teil 2", target: timms },
      { text: " ", target: null },
      { text: "(Passwort steht in ILIAS)", target: null },
    ]);
  });
});

describe("cellDates", () => {
  it("writes a teacher's full dates the app's way, the year only outside the study year", () => {
    expect(cellDates("09.11.2026", "2026-11-12")).toBe("Mo 09.11.");
    expect(cellDates("bis 4.1.2027, dann Klausur", "2026-11-12")).toBe("bis Mo 04.01., dann Klausur");
    expect(cellDates("31.02.2027", "2026-11-12")).toBe("31.02.2027");
    expect(cellDates("31.04.2027 oder 30.04.2027", "2026-11-12")).toBe("31.04.2027 oder Fr 30.04.");
    expect(cellDates("29.02.2027, 0.3.2027, 1.13.2027", "2026-11-12")).toBe("29.02.2027, 0.3.2027, 1.13.2027");
    expect(cellDates("Version 1.2.3", "2026-11-12")).toBe("Version 1.2.3");
  });
});
