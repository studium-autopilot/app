import { describe, expect, it } from "vitest";
import type { RefreshRun } from "../state/connections";
import { feedsReadBefore, feedsReadNow, NEVER_READ } from "./feedsRead";

const ILIAS = { ilias: { deadlines: 0, unknownKind: 0, dates: 0, warnings: 0 } };
const ALMA = { alma: { sessions: 0, allDaySkipped: 0, warnings: 0 } };
const run = (startedAt: number, feeds?: RefreshRun["feeds"]): RefreshRun => ({
  kind: "auto",
  startedAt,
  ms: 1,
  problem: null,
  expired: false,
  downloads: 0,
  failure: null,
  ...(feeds ? { feeds } : {}),
});

describe("feedsRead", () => {
  it("moves only what a refresh read, an empty feed too", () => {
    expect(feedsReadNow(NEVER_READ, {}, 5)).toEqual(NEVER_READ);
    expect(feedsReadNow({ ilias: 1, alma: 2 }, ILIAS, 5)).toEqual({ ilias: 5, alma: 2 });
    expect(feedsReadNow({ ilias: 1, alma: 2 }, { ...ILIAS, ...ALMA }, 5)).toEqual({ ilias: 5, alma: 5 });
  });

  it("takes an older install's times from its newest runs that read each feed", () => {
    expect(feedsReadBefore([run(9), run(8, ILIAS), run(7, { ...ILIAS, ...ALMA })], 9)).toEqual({ ilias: 8, alma: 7 });
    expect(feedsReadBefore([run(9)], 9)).toEqual(NEVER_READ);
  });

  it("goes by the last success where the log is full of runs that read none", () => {
    const failed = Array.from({ length: 20 }, (_, i) => run(30 - i));
    expect(feedsReadBefore(failed, 4)).toEqual({ ilias: 4, alma: 4 });
    expect(feedsReadBefore(failed.slice(1), 4)).toEqual(NEVER_READ);
    expect(feedsReadBefore([...failed.slice(1), run(5, ILIAS)], 4)).toEqual({ ilias: 5, alma: null });
  });
});
