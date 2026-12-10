import { describe, expect, it } from "vitest";
import type { SyncReport, SyncStop } from "@studium-autopilot/uni";
import type { RefreshRun } from "../state/connections";
import { backgroundBudget, BACKGROUND_BUDGET_MS, foldRound, leftFor, logRun, nextRound, ROUND_BUDGET_MS, TASK_LIMIT_MS } from "./backgroundRounds";

const T = 1_000_000;

function run(fields: Partial<RefreshRun> = {}): RefreshRun {
  return { kind: "background", startedAt: T + 100, ms: 25_000, problem: null, expired: false, downloads: 3, unknownItems: 0, failure: null, ...fields };
}

describe("nextRound", () => {
  it("follows a background run of this task that left documents", () => {
    expect(nextRound(run({ left: 5 }), T, T + 30_000)).toEqual({ taskStartedAt: T + 100, budgetMs: ROUND_BUDGET_MS });
  });

  it("ends when nothing is left, the task expired, or another refresh is the newest", () => {
    expect(nextRound(run(), T, T + 30_000)).toBeNull();
    expect(nextRound(run({ left: 5, expired: true }), T, T + 30_000)).toBeNull();
    expect(nextRound(run({ left: 5, kind: "user" }), T, T + 30_000)).toBeNull();
    expect(nextRound(run({ left: 5, startedAt: T - 1 }), T, T + 30_000)).toBeNull();
    expect(nextRound(undefined, T, T + 30_000)).toBeNull();
  });

  it("ends when the last round neither downloaded nor left less (a file that never fits a round)", () => {
    const before = run({ left: 5, downloads: 3 });
    expect(nextRound(run({ left: 5, downloads: 3 }), T, T + 90_000, before)).toBeNull();
    expect(nextRound(run({ left: 6, downloads: 3 }), T, T + 90_000, before)).toBeNull();
    expect(nextRound(run({ left: 5, downloads: 4 }), T, T + 90_000, before)).not.toBeNull();
    expect(nextRound(run({ left: 4, downloads: 3 }), T, T + 90_000, before)).not.toBeNull();
  });

  it("never runs past the task's limit, nor starts a round too short to finish a download", () => {
    expect(nextRound(run({ left: 5 }), T, T + TASK_LIMIT_MS - 20_000)?.budgetMs).toBe(20_000);
    expect(nextRound(run({ left: 5 }), T, T + TASK_LIMIT_MS - 9_000)).toBeNull();
  });
});

describe("foldRound", () => {
  it("keeps one line per task: from its start to the round's end, downloads added, the round's left", () => {
    const task = run({ left: 5, feeds: { alma: { sessions: 4, allDaySkipped: 0, warnings: 0 } } });
    const round = run({ startedAt: T + 30_000, ms: 60_000, downloads: 5, unknownItems: 2, problem: "server" });
    expect(foldRound(task, round)).toEqual({
      ...task,
      ms: 89_900,
      downloads: 8,
      unknownItems: 2,
      problem: "server",
      left: undefined,
    } satisfies Partial<RefreshRun>);
    expect(foldRound(task, round)).not.toHaveProperty("left");
    expect(foldRound(task, { ...round, left: 3 }).left).toBe(3);
  });

  it("keeps the task's failure and the most urgent problem with its closed services", () => {
    const task = run({ failure: { step: "feeds", error: "TypeError" }, problem: "vpn-required", closed: "alma" });
    const folded = foldRound(task, run({ expired: true }));
    expect(folded).toMatchObject({ failure: { step: "feeds", error: "TypeError" }, problem: "vpn-required", closed: "alma", expired: true });
    expect(foldRound(run({ problem: "server" }), run({ problem: null, closed: "ilias" }))).not.toHaveProperty("closed");
  });
});

describe("backgroundBudget", () => {
  it("is the first refresh's without a round, the round's with one", () => {
    expect(backgroundBudget(undefined)).toBe(BACKGROUND_BUDGET_MS);
    expect(backgroundBudget({ taskStartedAt: T, budgetMs: 12_000 })).toBe(12_000);
  });
});

describe("leftFor", () => {
  const report = (stop: SyncStop | null): SyncReport => ({
    startedAt: T, finishedAt: T, stop, folders: [], newVersions: [], removedCourses: 0, problems: { listings: {}, downloads: {} },
    deletedByStudent: 0, unknownTypes: {}, listed: 4, downloaded: 1, pending: { containers: 2, downloads: 3 },
  });

  it("counts what is left when the documents stopped at their budget, or its timer cut a download", () => {
    expect(leftFor(report({ reason: "budget" }), undefined)).toBe(5);
    expect(leftFor(report({ reason: "aborted" }), new AbortController().signal)).toBe(5);
  });

  it("is null when iOS ended the task, when nothing is left, or the sync stopped for another reason", () => {
    expect(leftFor(report({ reason: "aborted" }), AbortSignal.abort())).toBeNull();
    expect(leftFor({ ...report({ reason: "budget" }), pending: { containers: 0, downloads: 0 } }, undefined)).toBeNull();
    expect(leftFor(report({ reason: "login", attempt: null }), undefined)).toBeNull();
    expect(leftFor(report(null), undefined)).toBeNull();
    expect(leftFor(null, undefined)).toBeNull();
  });
});

describe("logRun", () => {
  it("folds a round into its task's line and puts anything else on top", () => {
    const task = run({ left: 5 });
    const user = run({ kind: "user", startedAt: T - 50_000 });
    const round = run({ startedAt: T + 30_000, downloads: 2 });
    expect(logRun([task, user], round, { taskStartedAt: T + 100, budgetMs: 60_000 }, 20)).toEqual([foldRound(task, round), user]);
    expect(logRun([user, task], round, { taskStartedAt: T + 100, budgetMs: 60_000 }, 20)).toEqual([round, user, task]);
    expect(logRun([task, user], round, undefined, 2)).toEqual([round, task]);
  });
});
