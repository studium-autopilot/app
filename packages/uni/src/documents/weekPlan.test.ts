import { describe, expect, it } from "vitest";
import type { PageBlock } from "../ilias/coursePage";
import { datedRows, rowsInWeek } from "./weekPlan";

const table = (...rows: string[][]): PageBlock => ({ kind: "table", rows: rows.map((cells) => cells.map((cell) => [cell])) });
const READ_ON = "2026-10-20";
const datesOf = (cell: string) => datedRows([table([cell])], READ_ON).map(({ from, to }) => [from, to]);

describe("datedRows", () => {
  it("reads the days and ranges teachers write in a week plan", () => {
    expect(datesOf("12.10.2026 - 16.10.2026")).toEqual([["2026-10-12", "2026-10-16"]]);
    expect(datesOf("12.10. – 16.10.")).toEqual([["2026-10-12", "2026-10-16"]]);
    expect(datesOf("21.12. bis 8.1.")).toEqual([["2026-12-21", "2027-01-08"]]);
    expect(datesOf("Woche 12.10.26")).toEqual([["2026-10-12", "2026-10-18"]]);
    expect(datesOf("13.11.2026 17:00 - 18:00")).toEqual([["2026-11-13", "2026-11-13"]]);
    expect(datesOf("3.2.202714:00 - 16:00")).toEqual([["2027-02-03", "2027-02-03"]]);
    // Without a year, the one nearest to the day the page was read: January after an October reading.
    expect(datesOf("Klausur 15.1.")).toEqual([["2027-01-15", "2027-01-15"]]);
  });

  it("dates nothing that isn't a day or a week", () => {
    for (const cell of ["Woche", "1", "Kapitel 1.2.3", "31.2.", "Vorlesungszeit 12.10. - 06.02.", "16.10. - 12.10."]) expect(datesOf(cell)).toEqual([]);
  });

  it("looks at the first three cells only, and counts tables inside boxes in reading order", () => {
    const plan = table(["Woche", "Datum", "Vorlesung"], ["1", "12.10.2026", "Lineare Algebra"], ["2", "19.10.2026", "Matrizen"]);
    const late = table(["Thema", "Raum", "Hinweis", "Termin 19.10.2026"]);
    const blocks: PageBlock[] = [{ kind: "paragraph", lines: ["Ablauf"] }, { kind: "box", blocks: [late] }, plan];
    expect(datedRows(blocks, READ_ON)).toEqual([
      { table: 1, row: 1, cell: 1, from: "2026-10-12", to: "2026-10-12" },
      { table: 1, row: 2, cell: 1, from: "2026-10-19", to: "2026-10-19" },
    ]);
  });
});

describe("rowsInWeek", () => {
  it("keeps the rows whose day or range touches the week of the date", () => {
    const rows = datedRows([table(["12.10.2026"], ["Mi 21.10.2026"], ["16.10. - 20.10."], ["26.10.2026"])], READ_ON);
    expect(rowsInWeek(rows, "2026-10-22").map((row) => row.row)).toEqual([1, 2]);
    expect(rowsInWeek(rows, "2026-10-18").map((row) => row.row)).toEqual([0, 2]);
    expect(rowsInWeek(rows, "2026-11-02")).toEqual([]);
  });
});
