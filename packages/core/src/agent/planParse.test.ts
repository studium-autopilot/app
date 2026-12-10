/** The snapshot reader on the plan's chapter rows, share setting and module fields (consent 3), and on their caps. */
import { describe, expect, it } from "vitest";
import { clockAt, studyData } from "../study/testFixtures";
import { agentSnapshot } from "./build";
import { parseAgentSnapshot } from "./parse";
import { AGENT_PLAN_MODULE_ROWS, AGENT_PLAN_ROWS, type AgentPlan, type AgentPlanChapter, type AgentPlanModule } from "./types";

const chapterList: AgentPlanChapter[] = [
  { id: "3", title: "Kosten", understood: true, parts: [{ id: "3/3.1", title: "Fixkosten" }, { id: "3/3.2", title: "Grenzkosten", understood: true }] },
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
const before: AgentPlanModule = { code: "S100", chapters: 8, understood: 2, thisWeek: 1, status: "behind", next: [] };
const plan: AgentPlan = {
  today: { date: "2026-11-17", minutes: 90, picks: [] },
  modules: [e101, { ...e101, code: "B110", chapterList: undefined, chaptersLeftOut: true }],
  settings: { share: 60, used: 60 },
};

const base = agentSnapshot(
  { study: studyData(), timetable: { series: [], sessions: [] }, changes: [], todos: [], status: { lastRefreshAt: null, problem: null, uniLogin: "none" }, plan: null, cards: null, documents: null },
  clockAt("2026-11-17", "14:02"),
);
const read = (value: unknown) => parseAgentSnapshot(JSON.parse(JSON.stringify({ ...base, plan: value })));
const withE101 = (change: Partial<AgentPlanModule> | Record<string, unknown>) => read({ ...plan, modules: [{ ...e101, ...change }] });
const withChapter = (index: number, change: Record<string, unknown>) =>
  withE101({ chapterList: chapterList.map((chapter, i) => (i === index ? { ...chapter, ...change } : chapter)) });
const path = (result: ReturnType<typeof read>) => (result.kind === "invalid" ? result.path : result.kind);

/** `chapters` chapters of `parts` sub-chapters each. */
const rows = (chapters: number, parts: number): AgentPlanChapter[] =>
  Array.from({ length: chapters }, (_, i) => ({
    id: `${i + 1}`,
    title: "Kapitel",
    ...(parts ? { parts: Array.from({ length: parts }, (_, j) => ({ id: `${i + 1}/${j + 1}`, title: "Teil" })) } : {}),
  }));

describe("the plan's chapter rows in the snapshot", () => {
  it("reads every new field, and a module of an app before them without any", () => {
    expect(read(plan)).toMatchObject({ kind: "ok" });
    expect(read({ ...plan, settings: undefined, modules: [before] })).toMatchObject({ kind: "ok" });
    expect(read({ ...plan, settings: { share: null, used: 70 } })).toMatchObject({ kind: "ok" });
  });

  it("names the first field that doesn't fit", () => {
    expect(path(read({ ...plan, settings: { share: 75, used: 70 } }))).toBe("plan.settings.share");
    expect(path(read({ ...plan, settings: { share: null, used: null } }))).toBe("plan.settings.used");
    expect(path(withE101({ semester: "WS 2026" }))).toBe("plan.modules.0.semester");
    expect(path(withE101({ target: "24.01.2027" }))).toBe("plan.modules.0.target");
    expect(path(withE101({ exam: undefined }))).toBe("plan.modules.0.exam");
    expect(path(withE101({ examEstimated: "no" }))).toBe("plan.modules.0.examEstimated");
    expect(path(withE101({ progress: 1.2 }))).toBe("plan.modules.0.progress");
    expect(path(withE101({ expected: -0.1 }))).toBe("plan.modules.0.expected");
    expect(path(withE101({ chaptersLeftOut: false, chapterList: undefined }))).toBe("plan.modules.0.chaptersLeftOut");
    expect(path(withChapter(0, { understood: false }))).toBe("plan.modules.0.chapterList.0.understood");
    expect(path(withChapter(1, { number: "" }))).toBe("plan.modules.0.chapterList.1.number");
    expect(path(withChapter(1, { number: "x".repeat(17) }))).toBe("plan.modules.0.chapterList.1.number");
    expect(path(withChapter(0, { parts: [{ id: "3/3.1", title: "Fixkosten", understood: 1 }] }))).toBe("plan.modules.0.chapterList.0.parts.0.understood");
  });

  it("takes the plan fields on every module or none, the share setting exactly with them, a chosen share as the one in effect", () => {
    expect(path(read({ ...plan, modules: [e101, before] }))).toBe("plan.modules.1.semester");
    expect(path(read({ ...plan, modules: [before, e101] }))).toBe("plan.modules.1.semester");
    expect(path(read({ ...plan, settings: undefined }))).toBe("plan.settings");
    expect(path(read({ ...plan, modules: [before] }))).toBe("plan.settings");
    expect(path(read({ ...plan, settings: { share: 60, used: 80 } }))).toBe("plan.settings.used");
    expect(path(read({ ...plan, settings: { share: null, used: 80 } }))).toBe("ok");
  });

  it("takes the plan fields together or not at all, with exactly one of the rows and `chaptersLeftOut`", () => {
    expect(path(read({ ...plan, modules: [{ ...before, progress: 0.5 }] }))).toBe("plan.modules.0.progress");
    expect(path(read({ ...plan, modules: [{ ...before, chapterList: [] }] }))).toBe("plan.modules.0.chapterList");
    expect(path(withE101({ chaptersLeftOut: true }))).toBe("plan.modules.0.chapterList");
    expect(path(withE101({ chapterList: undefined }))).toBe("plan.modules.0.chapterList");
  });

  it("holds every chapter of the list, ids unique and in the grammar, each sub-chapter under its own chapter's id", () => {
    expect(path(withE101({ chapters: 4 }))).toBe("plan.modules.0.chapterList");
    expect(path(withChapter(1, { id: "3" }))).toBe("plan.modules.0.chapterList.1.id");
    expect(path(withChapter(1, { id: "Kapitel 4" }))).toBe("plan.modules.0.chapterList.1.id");
    expect(path(withChapter(1, { id: "3/3.3" }))).toBe("plan.modules.0.chapterList.1.id");
    expect(path(withChapter(0, { parts: [{ id: "4/3.1", title: "Fixkosten" }] }))).toBe("plan.modules.0.chapterList.0.parts.0.id");
    expect(path(withChapter(0, { parts: [{ id: "3/3 1", title: "Fixkosten" }] }))).toBe("plan.modules.0.chapterList.0.parts.0.id");
    expect(path(withChapter(0, { parts: [{ id: "3/3.1", title: "a" }, { id: "3/3.1", title: "b" }] }))).toBe("plan.modules.0.chapterList.0.parts.1.id");
  });

  it("cuts titles at 60 characters", () => {
    expect(path(withChapter(1, { title: "x".repeat(60) }))).toBe("ok");
    expect(path(withChapter(1, { title: "x".repeat(61) }))).toBe("plan.modules.0.chapterList.1.title");
    expect(path(withChapter(0, { parts: [{ id: "3/3.1", title: "x".repeat(61) }] }))).toBe("plan.modules.0.chapterList.0.parts.0.title");
  });

  it("leaves out only the sub-chapters of the last chapters, and says how many", () => {
    expect(path(withChapter(2, { partsLeftOut: 0 }))).toBe("plan.modules.0.chapterList.2.partsLeftOut");
    expect(path(withChapter(2, { partsLeftOut: 1.5 }))).toBe("plan.modules.0.chapterList.2.partsLeftOut");
    expect(path(withChapter(2, { parts: [{ id: "5/5.1", title: "Teil" }] }))).toBe("plan.modules.0.chapterList.2.parts");
    const early = [{ id: "3", title: "Kosten", partsLeftOut: 2 }, { id: "4", title: "Märkte", parts: [{ id: "4/4.1", title: "Teil" }] }];
    expect(path(withE101({ chapters: 2, chapterList: early }))).toBe("plan.modules.0.chapterList.1.parts");
  });

  it("holds at most 200 rows a module and 800 in all, the ladder's top rung", () => {
    const at = (list: AgentPlanChapter[], code = "E101") => ({ ...e101, code, chapters: list.length, chapterList: list });
    expect(path(read({ ...plan, modules: [at(rows(40, 4))] }))).toBe("ok");
    expect(AGENT_PLAN_MODULE_ROWS).toBe(200);
    expect(path(read({ ...plan, modules: [at([...rows(40, 4), { id: "41", title: "Kapitel" }])] }))).toBe("plan.modules.0.chapterList");
    const full = ["A", "B", "C", "D"].map((code) => at(rows(40, 4), code));
    expect(path(read({ ...plan, modules: full }))).toBe("ok");
    expect(AGENT_PLAN_ROWS).toBe(800);
    expect(path(read({ ...plan, modules: [...full, at(rows(1, 0), "E")] }))).toBe("plan.modules");
    expect(path(read({ ...plan, modules: [...full, { ...at([], "E"), chapters: 7, chapterList: undefined, chaptersLeftOut: true }] }))).toBe("ok");
  });
});
