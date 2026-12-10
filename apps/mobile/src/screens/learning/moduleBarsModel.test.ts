import { describe, expect, it } from "vitest";
import type { IsoDate } from "@studium-autopilot/core";
import type { PlanChapter } from "../../services/planView";
import { moduleBar, moduleBarLabel } from "./moduleBarsModel";

const flags = { overdue: false, pastDue: false, notAvailable: false, lecture: null, interimTest: null, estimated: false };
const chapter = (number: string, due: IsoDate, share = 0): PlanChapter => ({
  key: `S100:WS 2026/27:${number}`,
  number,
  title: `Kapitel ${number}`,
  share,
  ticked: share >= 1,
  due,
  minutes: 60,
  flags,
  url: null,
  lectureDate: null,
  interimTestDate: null,
  parts: [],
});

describe("moduleBar", () => {
  const chapters = [
    chapter("1", "2026-11-01", 0),
    chapter("2", "2026-11-08", 1),
    chapter("3", "2026-11-15", 0.5),
    chapter("4", "2026-11-22", 1),
    chapter("5", "2026-11-29", 0),
  ];

  it("counts understood chapters in any order, a partly ticked one not", () => {
    expect(moduleBar(chapters, "2026-11-10")).toMatchObject({ understood: 2, total: 5 });
  });

  it("wants the chapters due before today: a chapter due on Sunday counts from Monday", () => {
    expect(moduleBar(chapters, "2026-11-15").target).toBe(2);
    expect(moduleBar(chapters, "2026-11-16").target).toBe(3);
  });

  it("wants nothing before the first chapter falls due and everything after the last", () => {
    expect(moduleBar(chapters, "2026-10-20").target).toBe(0);
    expect(moduleBar(chapters, "2026-12-01").target).toBe(5);
  });

  it("names both counts for VoiceOver", () => {
    expect(moduleBarLabel({ understood: 2, total: 5, target: 3 })).toBe("2 von 5 Kapiteln verstanden, laut Plan 3");
    expect(moduleBarLabel({ understood: 0, total: 1, target: 0 })).toBe("0 von 1 Kapitel verstanden, laut Plan 0");
  });
});
