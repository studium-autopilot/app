import { describe, expect, it } from "vitest";
import { readCentralFile } from "../central/read";
import { buildModulePlan, type ModulePlanInput } from "./modulePlan";
import { fillToday, todayCandidates } from "./today";
import type { ChapterList } from "./types";

const file = {
  schema: 1,
  module: [{
    code: "X100",
    semester: "WS 2026/27",
    altklausuren: 8,
    kapitel: [
      { nr: "1", titel: "Grundbegriffe", seiten: 40, vorlesung: "2026-10-19", in_altklausuren: 8 },
      { nr: "2", titel: "Märkte", seiten: 60, vorlesung: "2026-11-02", zwischentest: "2026-11-27", teile: [{ nr: "2.1", titel: "Angebot" }, { nr: "2.2", titel: "Nachfrage" }] },
      { nr: "3", titel: "Kosten", seiten: 40 },
      { nr: "4", titel: "Wettbewerb", url: "https://books.core-econ.org/x/04.html" },
    ],
  }],
};

const list = (): ChapterList => {
  const r = readCentralFile("kapitel.json", file, () => true);
  if (!r.ok || !r.data[0]) throw new Error("fixture");
  return r.data[0];
};

const base = (over: Partial<ModulePlanInput> = {}): ModulePlanInput => {
  const l = list();
  return {
    list: l,
    done: new Set([l.chapters[0]!.key, l.chapters[1]!.parts[0]!.key]),
    lectureStart: "2026-10-12",
    lectureEnd: "2027-02-05",
    exam: "2027-02-15",
    share: 0.7,
    preLearn: true,
    timePerChapter: false,
    breaks: [{ from: "2026-12-23", to: "2027-01-06" }],
    daysOff: [],
    today: "2026-11-11",
    ...over,
  };
};

describe("buildModulePlan", () => {
  it("combines ticks, weights, lecture progress, the target, the plan and the status", () => {
    const m = buildModulePlan(base());
    expect(m.shares).toEqual([1, 0.5, 0, 0]);
    expect(m.weights).toEqual([40, 60, 40, 140 / 3]);
    expect(m.reached).toEqual([true, true, false, false]);
    expect(m.available).toEqual([true, true, false, true]);
    expect(m.target).toBe("2027-01-10");
    expect(m.due.every((d, i) => i === 0 || d >= m.due[i - 1]!)).toBe(true);
    expect(m.due[1]! <= "2026-11-22").toBe(true);
    expect(m.minutes).toEqual([80, 120, 80, 45]);
    expect(m.flags[1]!.interimTest).toBe("2026-11-27");
    expect(m.status.kind).toMatch(/^(onTrack|ahead|behind|preLearn)$/);
  });

  it("time per chapter uses past exams once switched on; an own plan start moves the start and the target", () => {
    const m = buildModulePlan(base({ timePerChapter: true, since: "2026-11-09" }));
    expect(m.weights[0]).toBe(60);
    expect(m.plan.weeks[0]!.monday).toBe("2026-11-09");
    expect(m.target).toBe("2027-01-17");
  });

  it("without pre-learning a chapter waits for its lecture and the target moves with it", () => {
    const m = buildModulePlan(base({ preLearn: false }));
    expect(m.due[2]! >= m.due[1]!).toBe(true);
    expect(m.estimated[2]).toBe(true);
    expect(m.target > "2027-01-10").toBe(true);
  });

  it("feeds Heute: the half-understood chapter 2 comes as its unticked sub-chapter", () => {
    const m = buildModulePlan(base());
    const l = list();
    const picks = fillToday(
      todayCandidates([{
        moduleCode: "X100",
        preLearn: true,
        classSoon: false,
        plan: m.plan,
        chapters: l.chapters.map((c, i) => ({
          key: c.key, weight: m.weights[i]!, share: m.shares[i]!, available: true, reached: m.reached[i]!, minutes: m.minutes[i]!,
          parts: c.parts.map((p) => ({ key: p.key, done: p.key === l.chapters[1]!.parts[0]!.key })),
        })),
      }], [], "2026-11-11"),
      120,
    );
    expect(picks.length).toBeGreaterThan(0);
    expect(picks[0]).toMatchObject({ kind: "chapter", index: 1, from: 0.5, to: 1, parts: [l.chapters[1]!.parts[1]!.key] });
  });
});
