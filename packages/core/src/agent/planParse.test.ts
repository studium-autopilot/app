import { describe, expect, it } from "vitest";
import { clockAt, studyData } from "../study/testFixtures";
import { agentSnapshot } from "./build";
import { parseAgentSnapshot } from "./parse";
import type { AgentPlan, AgentPlanChapter, AgentPlanModule } from "./types";

const chapterList: AgentPlanChapter[] = [
  { id: "3", title: "Kosten", understood: true, parts: [{ id: "3/3.1", title: "Fixkosten" }] },
  { id: "k7f3", number: "4", title: "Märkte" },
  { id: "5", title: "Wettbewerb", partsLeftOut: 6 },
];
const e101: AgentPlanModule = {
  code: "E101",
  chapters: 3,
  understood: 1,
  thisWeek: 1,
  status: "on_track",
  next: ["4 Märkte"],
  semester: "WS 2026/27",
  target: "2027-01-24",
  exam: "2027-02-10",
  examEstimated: false,
  progress: 0.4,
  expected: 0.35,
  chapterList,
};
const { chapterList: _omitted, ...e101WithoutChapters } = e101;
const plan: AgentPlan = {
  today: { date: "2026-11-17", minutes: 90, picks: [] },
  modules: [e101, { ...e101WithoutChapters, code: "B110", chaptersLeftOut: true }],
  settings: { share: 60, used: 60 },
};

const base = agentSnapshot(
  {
    study: studyData(),
    timetable: { series: [], sessions: [] },
    changes: [],
    todos: [],
    status: { lastRefreshAt: null, problem: null, uniLogin: "none" },
    plan: null,
    cards: null,
    documents: null,
  },
  clockAt("2026-11-17", "14:02"),
);
const path = (value: unknown) => {
  const r = parseAgentSnapshot(JSON.parse(JSON.stringify({ ...base, plan: value })));
  return r.kind === "invalid" ? r.path : r.kind;
};

describe("agent plan snapshot parsing", () => {
  it("accepts full consent-3 plans and legacy plans without chapter fields", () => {
    expect(path(plan)).toBe("ok");
    expect(
      path({
        ...plan,
        settings: undefined,
        modules: [{ code: "S100", chapters: 8, understood: 2, thisWeek: 1, status: "behind", next: [] }],
      }),
    ).toBe("ok");
  });

  it("rejects mismatched settings, invalid chapter ids, bad sub-chapter parents, or missing lists", () => {
    expect(path({ ...plan, settings: { share: 60, used: 80 } })).toBe("plan.settings.used");
    expect(path({ ...plan, modules: [{ ...e101, chapterList: undefined }] })).toBe("plan.modules.0.chapterList");
    expect(path({ ...plan, modules: [{ ...e101, chapters: 4 }] })).toBe("plan.modules.0.chapterList");
    expect(
      path({
        ...plan,
        modules: [
          {
            ...e101,
            chapterList: [
              { id: "3", title: "K", parts: [{ id: "4/3.1", title: "T" }] },
              chapterList[1]!,
              chapterList[2]!,
            ],
          },
        ],
      }),
    ).toBe("plan.modules.0.chapterList.0.parts.0.id");
    expect(
      path({
        ...plan,
        modules: [{ ...e101, chapterList: [{ id: "3", title: "x".repeat(61) }, chapterList[1]!, chapterList[2]!] }],
      }),
    ).toBe("plan.modules.0.chapterList.0.title");
  });
});
