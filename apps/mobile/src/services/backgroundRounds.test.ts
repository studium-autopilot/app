import { expect, it } from "vitest";
import type { RefreshRun } from "../state/connections";
import { foldRound } from "./backgroundRounds";

const run = (over: Partial<RefreshRun>): RefreshRun => ({
  startedAt: 0,
  kind: "background",
  ms: 25_000,
  problem: null,
  expired: false,
  downloads: 0,
  failure: null,
  ...over,
});

it("a background task whose later round reached ILIAS doesn't count as one that reached nothing", () => {
  const lost = run({ problem: "offline", unreached: true });
  expect(foldRound(lost, run({ startedAt: 25_000, downloads: 5, problem: "offline" })).unreached).toBeUndefined();
  expect(foldRound(lost, run({ startedAt: 25_000, problem: "offline", unreached: true })).unreached).toBe(true);
  expect(foldRound(run({ downloads: 2 }), run({ startedAt: 25_000, unreached: true })).unreached).toBeUndefined();
});
