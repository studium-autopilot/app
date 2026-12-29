import { describe, expect, it } from "vitest";
import { agentBoards } from "../agent";
import { lostFields, readBoard, readNewEntries, sameFigure, weekMarks, type Board, type BoardEntry } from "./index";

const TODAY = "2026-11-11"; // Wednesday
const result = readBoard({
  id: "lesen",
  title: "Leseliste",
  symbol: "book",
  color: "pink",
  headline: { label: "Diese Woche", log: "gelesen", fold: "sum", field: "seiten", over: "week", goal: 60 },
  logs: [
    {
      id: "gelesen",
      title: "Gelesen",
      fields: [
        { id: "text", label: "Text", kind: "choice", options: ["Mankiw", "Akerlof"] },
        { id: "seiten", label: "Seiten", kind: "number", unit: "S." },
        { id: "notiz", label: "Notiz", kind: "text" },
      ],
    },
  ],
  blocks: [
    { kind: "log", log: "gelesen" },
    { kind: "figures", items: [{ label: "Meiste Seiten", log: "gelesen", fold: "max", field: "seiten" }] },
    { kind: "checklist", id: "offen", title: "Offen", items: [{ id: "a", text: "Kapitel 1" }] },
  ],
});
if (result.kind !== "ok") throw new Error(result.problems.join("\n"));
const BOARD: Board = result.board;
const withFields = (fields: Board["logs"][number]["fields"]): Board => ({
  ...BOARD,
  logs: [{ ...BOARD.logs[0]!, fields }],
});
const read = (id: string, date: string, seiten: number): BoardEntry => ({
  id,
  log: "gelesen",
  date,
  values: { text: "Mankiw", seiten },
});

describe("lostFields", () => {
  const [text, seiten, notiz] = BOARD.logs[0]!.fields;
  it("names what recorded entries would no longer show, and nothing that only reads differently", () => {
    expect(lostFields(BOARD, BOARD)).toEqual([]);
    expect(lostFields(BOARD, withFields([text!, { ...seiten!, label: "Gelesene Seiten", step: 10 }, notiz!]))).toEqual(
      [],
    );
    expect(lostFields(BOARD, withFields([text!, { ...seiten!, unit: "min" }]))).toEqual([
      "gelesen.seiten",
      "gelesen.notiz",
    ]);
    expect(lostFields(BOARD, { ...BOARD, logs: [] })).toEqual(["gelesen"]);
  });
  it("names an option that is gone, and a ticked item no list holds any more", () => {
    const renamed = withFields([{ ...text!, options: ["Lehrbuch", "Akerlof", "Neu"] }, seiten!, notiz!]);
    expect(lostFields(BOARD, renamed)).toEqual(['gelesen.text "Mankiw"']);
    const without = { ...BOARD, blocks: BOARD.blocks.filter((block) => block.kind !== "checklist") };
    expect([lostFields(BOARD, without), lostFields(BOARD, without, ["offen/a"])]).toEqual([[], ["offen/a"]]);
    expect(lostFields(BOARD, BOARD, ["offen/a"])).toEqual([]);
    const weekly = BOARD.blocks.map((block) =>
      block.kind === "checklist" ? { ...block, repeat: "weekly" as const } : block,
    );
    expect(lostFields(BOARD, { ...BOARD, blocks: weekly }, ["offen/a"])).toEqual(["offen/a"]);
  });
});

describe("readNewEntries", () => {
  it("takes entries as models write them: without a day, or with the fields beside the log", () => {
    const sent = [
      { log: "gelesen", date: "2026-11-09", values: { text: "Mankiw", seiten: 12, notiz: " gut " } },
      { log: "gelesen", text: "Akerlof", seiten: 5 },
    ];
    expect(readNewEntries(sent, BOARD, TODAY)).toEqual({
      kind: "ok",
      entries: [
        { log: "gelesen", date: "2026-11-09", values: { text: "Mankiw", seiten: 12, notiz: "gut" } },
        { log: "gelesen", date: TODAY, values: { text: "Akerlof", seiten: 5 } },
      ],
    });
  });

  it("names every problem at once by its place", () => {
    const sent = [
      { log: "sport", values: {} },
      { log: "gelesen", date: "2026-11-12", values: { text: "Mankiw", seiten: 1 } },
      { log: "gelesen", date: "gestern", values: { text: "Mankiw", seiten: 1 } },
      { log: "gelesen", values: { text: "Mankiw", seiten: 1, minuten: 3 } },
      { log: "gelesen", values: { text: "Bibel", seiten: 1 } },
    ];
    const refused = readNewEntries(sent, BOARD, TODAY);
    expect(refused.kind === "refused" && refused.problems).toEqual([
      "entries[0] needs log, one of: gelesen",
      "entries[1] date 2026-11-12 is yet to come; today is 2026-11-11",
      "entries[2] date must be a day as YYYY-MM-DD",
      'entries[3] has no field "minuten"',
      'entries[4] needs text (one of "Mankiw", "Akerlof") and seiten (a number)',
    ]);
    expect(readNewEntries([], BOARD, TODAY).kind).toBe("refused");
    expect(readNewEntries(Array(101).fill(sent[0]), BOARD, TODAY).kind).toBe("refused");
  });
});

describe("the headline's week and its twin", () => {
  it("marks the days of this week that count, Monday first", () => {
    const entries = [read("1", "2026-11-08", 1), read("2", "2026-11-09", 1), read("3", TODAY, 1)];
    expect(weekMarks(BOARD.headline!, entries, TODAY)).toEqual([true, false, true, false, false, false, false]);
  });
  it("knows the same number under another name", () => {
    expect(sameFigure(BOARD.headline!, { ...BOARD.headline!, label: "Woche", goal: 80 })).toBe(true);
    expect(sameFigure(BOARD.headline!, { ...BOARD.headline!, over: "month" })).toBe(false);
  });
});

describe("agentBoards", () => {
  it("works out every number from all entries, and lists only the newest", () => {
    const tick = { id: "offen.a.once", log: "offen", date: TODAY, values: { done: 1 } };
    const entries = [read("1", "2026-10-01", 90), read("2", "2026-11-09", 12), read("3", TODAY, 8), tick];
    const [board] = agentBoards([{ board: BOARD, state: "on", entries }], TODAY, 2);
    expect(board).toEqual({
      layout: BOARD,
      state: "on",
      entries: 3,
      figures: [
        { label: "Diese Woche", over: "week", value: 20 },
        { label: "Meiste Seiten", value: 90 },
      ],
      latest: [
        { log: "gelesen", date: TODAY, values: { text: "Mankiw", seiten: 8 } },
        { log: "gelesen", date: "2026-11-09", values: { text: "Mankiw", seiten: 12 } },
      ],
      ticked: ["offen/a"],
    });
  });
});
