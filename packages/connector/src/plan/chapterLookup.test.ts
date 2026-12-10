/**
 * The lookup's cost on ids that fit nothing: each row's title key is made once per lookup, and only the problems the answer names
 * get suggestions. Counted in calls of `titleKey`, not in milliseconds, so the test can't flake on a busy machine; 200 unknown ids
 * on a 200-row module took 294 ms when every unknown id scanned every title.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AGENT_PLAN_MODULE_ROWS, MAX_CHAPTER_IDS, titleKey } from "@studium-autopilot/core";
import type * as Core from "@studium-autopilot/core";
import { lookUpChapters } from "./chapterLookup";
import { PROBLEMS_SHOWN } from "./planText";
import { worstPlanModule } from "./testing";

vi.mock("@studium-autopilot/core", async (original) => {
  const core = await original<typeof Core>();
  return { ...core, titleKey: vi.fn(core.titleKey) };
});

const counted = vi.mocked(titleKey);
const chapters = worstPlanModule("E101").chapterList ?? [];

beforeEach(() => {
  counted.mockClear();
});

describe("lookUpChapters on ids that fit no row", () => {
  it(`makes each title key once and suggests only for the ${PROBLEMS_SHOWN} problems the answer names`, () => {
    // Ids of three letters or more, so each is looked for among the title words too.
    const ids = Array.from({ length: MAX_CHAPTER_IDS }, (_, i) => `zq${i.toString().padStart(3, "0")}`);
    const found = lookUpChapters(chapters, ids, []);
    expect(found).toMatchObject({ ok: false, kind: "problems", suggestions: [] });
    expect(found.ok === false && found.kind === "problems" && found.problems).toHaveLength(MAX_CHAPTER_IDS);
    expect(counted.mock.calls.length).toBeLessThanOrEqual(AGENT_PLAN_MODULE_ROWS + PROBLEMS_SHOWN);
  });

  it("makes no title key when every id it names is found or ambiguous", () => {
    expect(lookUpChapters(chapters, ["1", "2.1"], []).ok).toBe(true);
    expect(counted).not.toHaveBeenCalled();
  });

  it("still suggests the rows an unknown id may mean, by title word", () => {
    const found = lookUpChapters(chapters, ["Elastizit"], []);
    expect(found.ok === false && found.kind === "problems" && found.suggestions.length).toBe(PROBLEMS_SHOWN);
  });
});
