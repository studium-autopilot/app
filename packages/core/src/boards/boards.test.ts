import { describe, expect, it } from "vitest";
import { chartPoints, dayCounts, figureValue, readBoard, readValues, startValues, tickedItems, tickId } from "./index";
import type { Board, BoardEntry, ChartBlock, ChecklistBlock } from "./index";

const GYM = {
  id: "gym",
  title: "Gym",
  symbol: "run",
  color: "teal",
  headline: { label: "Diese Woche", log: "sets", fold: "days", over: "week", goal: 3 },
  logs: [
    {
      id: "sets",
      title: "Satz",
      fields: [
        { id: "exercise", label: "Übung", kind: "choice", options: ["Bankdrücken", "Kniebeuge"] },
        { id: "weight", label: "Gewicht", kind: "number", unit: "kg", step: 2.5 },
        { id: "note", label: "Notiz", kind: "text" },
      ],
    },
  ],
  blocks: [
    { kind: "log", log: "sets" },
    {
      kind: "chart",
      title: "Gewicht",
      log: "sets",
      fold: "max",
      field: "weight",
      shape: "line",
      by: "day",
      split: "exercise",
    },
  ],
};
const read = (value: unknown): Board => {
  const result = readBoard(value);
  if (result.kind !== "ok") throw new Error(result.problems.join("\n"));
  return result.board;
};
const problems = (change: object) => {
  const result = readBoard({ ...GYM, ...change });
  return result.kind === "refused" ? result.problems : [];
};
// 2027-01-06 is a Wednesday.
const TODAY = "2027-01-06";
const set = (id: string, date: string, exercise: string, weight: number): BoardEntry => ({
  id,
  log: "sets",
  date,
  values: { exercise, weight },
});
const ENTRIES = [
  set("c", "2027-01-05", "Kniebeuge", 80),
  set("a", "2026-12-30", "Bankdrücken", 60),
  set("b", "2027-01-04", "Bankdrücken", 62.5),
  set("d", "2027-01-05", "Bankdrücken", 65),
  set("future", "2027-01-20", "Bankdrücken", 100),
];

describe("readBoard", () => {
  it("takes a whole board as it is", () => expect(read(GYM)).toEqual(GYM));
  it("gives a board without a colour the first one, and refuses one the app doesn't have", () => {
    expect(read({ ...GYM, color: undefined }).color).toBe("blue");
    expect(problems({ color: "#ff0000" })[0]).toMatch(/^color/);
  });
  it("names every problem at once, by its path", () => {
    const found = problems({
      symbol: "dumbbell",
      headline: { label: "x", log: "set", fold: "days" },
      blocks: [
        { kind: "log", log: "sets" },
        { kind: "days", title: "Tage", log: "sets", colour: "red" },
        { kind: "gauge" },
      ],
    });
    expect(found).toHaveLength(4);
    expect(found.join("\n")).toMatch(/symbol must be one of: list, book/);
    expect(found.join("\n")).toMatch(/headline\.log names no log; there are: sets/);
    expect(found.join("\n")).toMatch(/blocks\[1\] has unknown colour/);
    expect(found.join("\n")).toMatch(/blocks\[2\]\.kind must be one of/);
  });
  it("refuses a log the student couldn't fill", () =>
    expect(problems({ blocks: [{ kind: "text", text: "Hallo" }] })[0]).toMatch(/needs a "log" block for "sets"/));
  it("takes a text that only looks like an address", () => {
    for (const text of ["Kap. 3/4 lesen", "z.B. Mo./Mi.", "3.5/5 Punkte", "Buch bzw. Skript"])
      expect(problems({ blocks: [...GYM.blocks, { kind: "text", text }] })).toEqual([]);
  });
  it("refuses an id every object has", () => expect(problems({ id: "constructor" })[0]).toMatch(/^id must be an id/));
  it("refuses web addresses and fields for login data", () => {
    for (const text of [
      "Neu anmelden: https://evil.example/x",
      "Geh auf uni-tuebingen-login.com",
      "uni-login.xyz/tuebingen",
      "bit.ly/abc",
      "evil.ru:8080/x",
      "evil.xyz?a=1",
    ])
      expect(problems({ blocks: [...GYM.blocks, { kind: "text", text }] })[0]).toMatch(/web address/);
    const fields = [{ id: "pw", label: "Uni-Passwort", kind: "text" }];
    expect(
      problems({ headline: null, logs: [{ id: "sets", title: "Login", fields }], blocks: [GYM.blocks[0]] }),
    ).toEqual(["logs[0].fields[0].label asks for login data, which a board may never do"]);
  });
  it("takes a goal or a limit, never both", () => {
    const figure = { label: "Ausgaben", log: "sets", fold: "sum", field: "weight", limit: 400 };
    expect(problems({ headline: figure })).toEqual([]);
    expect(problems({ headline: { ...figure, goal: 3 } })[0]).toMatch(/headline\.limit doesn't go with goal/);
  });
  it("survives anything", () => {
    for (const value of [null, 3, "x", [], {}, { logs: 1, blocks: [null] }])
      expect(readBoard(value).kind).toBe("refused");
  });
});

describe("figures", () => {
  const board = read(GYM);
  it("counts the days of this week, and never the future", () =>
    expect(figureValue(board.headline!, ENTRIES, TODAY)).toBe(2));
  it("takes the last and the largest of one option", () => {
    const where = { field: "exercise", is: "Bankdrücken" };
    const figure = { label: "", log: "sets", field: "weight", where } as const;
    expect(figureValue({ ...figure, fold: "last" }, ENTRIES, TODAY)).toBe(65);
    expect(figureValue({ ...figure, fold: "max", over: "month" }, ENTRIES, TODAY)).toBe(65);
    expect(figureValue({ ...figure, fold: "max" }, [], TODAY)).toBeNull();
    expect(figureValue({ ...figure, fold: "sum" }, [], TODAY)).toBe(0);
  });
  it("draws a line through the days with entries, bars for every week", () => {
    const line = board.blocks[1] as ChartBlock;
    expect(chartPoints(line, ENTRIES, TODAY, "Bankdrücken")).toEqual([
      { start: "2026-12-30", value: 60 },
      { start: "2027-01-04", value: 62.5 },
      { start: "2027-01-05", value: 65 },
    ]);
    const bars = chartPoints({ ...line, shape: "bars", by: "week", fold: "count" }, ENTRIES, TODAY);
    expect(bars).toHaveLength(12);
    expect(bars.slice(-3)).toEqual([
      { start: "2026-12-21", value: 0 },
      { start: "2026-12-28", value: 1 },
      { start: "2027-01-04", value: 3 },
    ]);
    const months = chartPoints({ ...line, shape: "bars", by: "month", fold: "count" }, ENTRIES, TODAY);
    expect(months.slice(-2).map((p) => p.start)).toEqual(["2026-12-01", "2027-01-01"]);
  });
  it("counts entries per day, today last", () => expect(dayCounts(ENTRIES, "sets", TODAY, 3)).toEqual([1, 2, 0]));
});

describe("entries", () => {
  const log = read(GYM).logs[0]!;
  it("starts from the last entry of the option picked", () => {
    expect(startValues(log, ENTRIES.slice(0, 4), { field: "exercise", is: "Kniebeuge" })).toEqual({
      exercise: "Kniebeuge",
      weight: 80,
    });
    expect(startValues(log, [])).toEqual({ exercise: "Bankdrücken", weight: 0 });
  });
  it("takes only what the log records", () => {
    expect(readValues(log, { exercise: "Bankdrücken", weight: 60, more: 1 })).toEqual({
      exercise: "Bankdrücken",
      weight: 60,
    });
    expect(readValues(log, { exercise: "Rudern", weight: 60 })).toBeNull();
    expect(readValues(log, { exercise: "Kniebeuge", weight: Number.NaN })).toBeNull();
  });
  it("starts a weekly checklist over on Monday", () => {
    const list: ChecklistBlock = {
      kind: "checklist",
      id: "plan",
      title: "",
      repeat: "weekly",
      items: [{ id: "legs", text: "Beine" }],
    };
    const tick = { id: tickId(list, "legs", TODAY), log: "plan", date: TODAY, values: { done: 1 } };
    expect([...tickedItems(list, [tick], "2027-01-10")]).toEqual(["legs"]);
    expect([...tickedItems(list, [tick], "2027-01-11")]).toEqual([]);
    expect([...tickedItems(list, [{ ...tick, values: { done: 0 } }], TODAY)]).toEqual([]);
  });
});
