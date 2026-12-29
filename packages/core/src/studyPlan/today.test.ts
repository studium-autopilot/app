import { describe, expect, it } from "vitest";
import type { IsoDate } from "../time/isoDate";
import type { StudyPlan } from "./plan";
import { checkKeys, fillToday, todayCandidates, type TodayModule, type TodayPick } from "./today";

const studyPlan = (weeks: [IsoDate, number][], due: IsoDate[], total: number): StudyPlan => ({
  weeks: weeks.map(([monday, target]) => ({ monday, capacity: 1, fullCapacity: 1, target, learnt: target })),
  due,
  total,
  done: 0,
  known: 0,
  currentWeek: 0,
  base: 0,
});
type Over = Partial<{
  share: number;
  available: boolean;
  reached: boolean;
  minutes: number;
  parts: { key: string; done: boolean }[];
}>;
const chapter = (key: string, over: Over = {}) => ({
  key,
  weight: 1,
  share: 0,
  available: true,
  reached: true,
  minutes: 60,
  parts: [],
  ...over,
});
const label = (c: TodayPick) => (c.kind === "chapter" ? c.key : c.todoId);
const parts = (n: number, done = 0) => Array.from({ length: n }, (_, i) => ({ key: `p${i + 1}`, done: i < done }));

describe("todayCandidates and fillToday", () => {
  const today = "2026-11-03";
  const modules: TodayModule[] = [
    {
      moduleCode: "X100",
      preLearn: true,
      classSoon: false,
      chapters: [chapter("x1"), chapter("x2")],
      plan: studyPlan(
        [
          ["2026-10-19", 1],
          ["2026-10-26", 1],
          ["2026-11-02", 2],
        ],
        ["2026-10-25", "2026-11-08"],
        2,
      ),
    },
    {
      moduleCode: "Z300",
      preLearn: true,
      classSoon: true,
      chapters: [chapter("z1"), chapter("z2", { share: 1 })],
      plan: studyPlan(
        [
          ["2026-11-02", 1],
          ["2026-11-09", 2],
        ],
        ["2026-11-08", "2026-11-15"],
        2,
      ),
    },
  ];
  const todos = [
    { id: "a", text: "Übung 02", moduleCode: "Y200", due: "2026-11-04", done: false },
    { id: "c", text: "Lesen", due: "2026-11-06", done: false },
    { id: "d", text: "Erledigt", due: "2026-11-03", done: true },
  ];

  it("prioritises overdue > urgent todo > class soon > week > near todo, and does not refill checked rows", () => {
    const all = todayCandidates(modules, todos, today);
    expect(all.map((c) => [label(c), c.rank])).toEqual([
      ["x1", 0],
      ["a", 1],
      ["z1", 2],
      ["x2", 3],
      ["c", 4],
    ]);
    const first = fillToday(all, 120);
    expect(first.map(label)).toEqual(["x1", "a", "z1"]);
    expect(fillToday(all, 120, first.slice(0, 1))).toEqual(first.slice(1));
    expect(fillToday(all, 0)).toEqual([]);
  });

  it("picks unticked sub-chapters to fit today's budget and respects preLearn=false", () => {
    const m: TodayModule = {
      ...modules[0]!,
      chapters: [chapter("x1", { share: 1 }), chapter("x2", { share: 2 / 6, parts: parts(6, 2) })],
      plan: studyPlan(
        [
          ["2026-10-26", 1],
          ["2026-11-02", 1 + 5 / 6],
          ["2026-11-09", 2],
        ],
        ["2026-11-01", "2026-11-15"],
        2,
      ),
    };
    const [pick] = todayCandidates([m], [], today);
    expect(pick).toMatchObject({ key: "x2", parts: ["p3", "p4", "p5"], minutes: 30 });
    expect(checkKeys(pick!)).toEqual(["p3", "p4", "p5"]);

    const noPre: TodayModule = {
      ...modules[0]!,
      preLearn: false,
      chapters: [chapter("x1", { reached: false }), chapter("x2")],
    };
    expect(todayCandidates([noPre], [], today).map(label)).toEqual(["x2"]);
  });
});
