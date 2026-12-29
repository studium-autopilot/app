import type { Board, BoardFigure, BoardLog } from "@studium-autopilot/core";
import { describe, expect, it } from "vitest";
import {
  amount,
  bucketName,
  daysDone,
  entryText,
  fieldName,
  figureText,
  leadText,
  madeBy,
  mayText,
  onlyHereText,
  typedAmount,
  typedText,
} from "./boardText";

const log: BoardLog = {
  id: "satz",
  title: "Satz",
  fields: [
    { id: "gewicht", label: "Gewicht", kind: "number", unit: "kg" },
    { id: "uebung", label: "Übung", kind: "choice", options: ["Kniebeuge", "Rudern"] },
    { id: "wdh", label: "Wiederholungen", kind: "number" },
  ],
};
const board: Board = {
  id: "gym",
  title: "Gym",
  symbol: "run",
  color: "teal",
  logs: [log],
  blocks: [{ kind: "log", log: "satz" }],
};
const entry = { id: "a", log: "satz", date: "2027-01-05", values: { gewicht: 82.5, uebung: "Kniebeuge", wdh: 8 } };

describe("amounts", () => {
  it("writes numbers the German way", () =>
    expect([amount(62.5, "kg"), amount(9000), amount(12480), amount(1234567.891), amount(0)]).toEqual([
      "62,5\u00a0kg",
      "9.000",
      "12.480",
      "1.234.567,89",
      "0",
    ]));
  it("reads a comma or a point, and nothing else", () =>
    expect(["62,5", " 62.5 ", "", "8h", "1,000.5"].map(typedAmount)).toEqual([62.5, 62.5, null, null, null]));
  it("reads a number back as it writes it", () =>
    expect(["12.000", "1.000,5", "1.234.567", "0.125"].map(typedAmount)).toEqual([12000, 1000.5, 1234567, 0.125]));
});

describe("lines", () => {
  it("leads an entry with its choice", () =>
    expect(entryText(log, entry)).toEqual({ title: "Kniebeuge", meta: "82,5\u00a0kg · 8 Wiederholungen" }));
  it("says a figure's goal, and a dash where there is no number yet", () => {
    const figure = { label: "Bestes", log: "satz", fold: "max", field: "gewicht", goal: 100 } as const;
    expect(figureText(board, figure, [entry], "2027-01-06")).toEqual({
      value: "82,5\u00a0kg",
      sub: "Ziel 100\u00a0kg",
      of: "100\u00a0kg",
      bar: 0.825,
    });
    expect(figureText(board, figure, [], "2027-01-06")).toMatchObject({ value: "–", bar: 0 });
  });
  it("warns once a limit is passed", () => {
    const figure = { label: "Budget", log: "satz", fold: "sum", field: "gewicht", limit: 80 } as const;
    expect(figureText(board, figure, [entry], "2027-01-06")).toMatchObject({
      sub: "höchstens 80\u00a0kg",
      bar: 1,
      over: true,
    });
  });
  it("says on the headline what is left, a count without its unit", () => {
    const days = { label: "Training", log: "satz", fold: "days", over: "week", goal: 3 } as const;
    const best = { label: "Bestes", log: "satz", fold: "max", field: "gewicht", goal: 100 } as const;
    const lead = (figure: BoardFigure, entries = [entry]) => leadText(board, figure, entries, "2027-01-06");
    expect(lead(days)).toMatchObject({ value: "1", of: "von 3", left: "noch 2", count: 1 });
    expect(lead(best)).toMatchObject({ of: "von 100", left: "noch 17,5\u00a0kg", count: null });
    expect(lead({ ...best, goal: 80 })).toMatchObject({ left: "Ziel erreicht", share: 1 });
    expect(lead(days, [])).toMatchObject({ value: "0", left: "noch 3", share: 0 });
  });
  it("says on the headline what a limit still leaves, and by how much it is passed", () => {
    const budget = { label: "Budget", log: "satz", fold: "sum", field: "gewicht" } as const;
    const left = (limit: number) => leadText(board, { ...budget, limit }, [entry], "2027-01-06");
    expect(left(100)).toMatchObject({ of: "von höchstens 100", left: "noch 17,5\u00a0kg" });
    expect(left(80)).toMatchObject({ left: "2,5\u00a0kg drüber", share: 1 });
  });
  it("reaches a goal of 1 with ten times 0.1, and holds 3.125 in the form as it was typed", () => {
    const tenths = Array.from({ length: 10 }, (_, i) => ({ ...entry, id: `t${i}`, values: { gewicht: 0.1 } }));
    const sum = { label: "Summe", log: "satz", fold: "sum", field: "gewicht", goal: 1 } as const;
    expect(leadText(board, sum, tenths, "2027-01-06")).toMatchObject({ left: "Ziel erreicht", share: 1 });
    expect([typedText(3.125), typedAmount(typedText(3.125)), typedText(12_000)]).toEqual(["3,125", 3.125, "12000"]);
  });
  it("tells VoiceOver which days are done", () =>
    expect([
      daysDone([true, false, true, false, false, false, false], "2027-01-06"),
      daysDone([], "2027-01-06"),
    ]).toEqual(["Montag, Mittwoch", null]));
  it("names this device where pages stay on it", () =>
    expect([onlyHereText("iPad"), onlyHereText("Android")]).toEqual([
      "Eigene Seiten gibt es nur auf diesem iPad. iCloud überträgt sie nicht.",
      "Eigene Seiten gibt es nur auf diesem Gerät.",
    ]));
  it("names a web assistant by its host, and a program on the computer never as one", () => {
    const local = { client: "localhost", kind: "local" } as const;
    expect([{ client: "claude.ai", kind: "web" } as const, local, null].map(madeBy)).toEqual([
      "claude.ai",
      "deinem Assistenten (Programm auf deinem Rechner)",
      "deinem Assistenten",
    ]);
    expect(mayText(board, local)).toMatch(/^Dein Assistent kann dann lesen/);
  });
  it("names a field's unit once", () =>
    expect([fieldName("Gewicht", "kg"), fieldName("Geschriebene Wörter", "Wörter"), fieldName("Seiten")]).toEqual([
      "Gewicht in kg",
      "Geschriebene Wörter",
      "Seiten",
    ]));
  it("names a month in full", () => expect(bucketName("month", "2026-11-01")).toBe("November 2026"));
});
