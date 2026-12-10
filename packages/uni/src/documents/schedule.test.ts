import { describe, expect, it } from "vitest";
import { activeCourses, backoffDelay, DAY_MS, HOUR_MS, nextRevisit, REVISIT, unavailableDelay } from "./schedule";
import { buildTree } from "./tree";
import type { ContainerRow, CourseRow, DocumentRow } from "./types";

describe("nextRevisit", () => {
  const intervals = (maxMs: number) => {
    let interval: number | null = null;
    const seen: number[] = [];
    for (let visit = 0; visit < 10; visit++) {
      interval = nextRevisit(interval, false, 0, maxMs).intervalMs;
      seen.push(interval / HOUR_MS);
    }
    return seen;
  };

  it("starts at 1 h, doubles while unchanged up to a day in active courses and 7 days in quiet ones", () => {
    expect(intervals(REVISIT.activeMaxMs)).toEqual([1, 2, 4, 8, 16, 24, 24, 24, 24, 24]);
    expect(intervals(REVISIT.quietMaxMs)).toEqual([1, 2, 4, 8, 16, 32, 64, 128, 168, 168]);
    expect(nextRevisit(7 * DAY_MS, true, 1_000, REVISIT.quietMaxMs)).toEqual({ intervalMs: HOUR_MS, nextVisitAt: 1_000 + HOUR_MS });
  });
});

describe("activeCourses", () => {
  const NOW = Date.UTC(2026, 10, 9, 12);
  const course = (refId: string, completeAt: number | null): CourseRow => ({
    refId, type: "crs", title: refId, description: "", moduleCode: null, position: 0, topFolder: refId, subfolder: "", firstSeenAt: 0, removedAt: null, completeAt,
  });
  const root = (refId: string, changedAt: number | null): ContainerRow => ({
    id: refId, courseId: refId, parentId: null, type: "crs", title: refId, description: "", name: "", position: 0, blockTitle: "", hint: "", removedAt: null,
    listedAt: 0, changedAt, intervalMs: HOUR_MS, nextVisitAt: 0, failures: 0, problem: null, page: [], pageDescription: "", listingVersion: 1,
  });
  const file = (courseId: string, modifiedDate: string) => ({ id: `${courseId}-f`, courseId, parentId: courseId, modifiedDate }) as DocumentRow;

  it("counts a course as active while its newest file or a change seen after its first crawl is under 60 days old", () => {
    const tree = buildTree({
      courses: [course("new", null), course("running", 0), course("old", 0), course("woken", NOW - 200 * DAY_MS)],
      containers: [root("new", NOW), root("running", NOW), root("old", NOW - 100 * DAY_MS), root("woken", NOW - 3 * DAY_MS)],
      documents: [file("running", "2026-10-20"), file("old", "2025-12-01"), file("woken", "2025-12-01")],
    });
    // "running": its first-crawl change doesn't count, its file of 20.10. does. "old": the first crawl long ago, files from last year.
    expect([...activeCourses(tree, NOW)].sort()).toEqual(["new", "running", "woken"]);
  });
});

describe("backoffs", () => {
  it("doubles per failure with a cap", () => {
    expect([1, 2, 3, 10].map((failures) => backoffDelay(failures, 100, 500))).toEqual([100, 200, 400, 500]);
  });

  it("follows Retry-After within a minute and a day, else doubles from 15 min to 6 h", () => {
    expect(unavailableDelay(120, 1)).toBe(120_000);
    expect(unavailableDelay(1, 1)).toBe(60_000);
    expect(unavailableDelay(10 ** 7, 1)).toBe(DAY_MS);
    expect([1, 2, 6].map((runs) => unavailableDelay(null, runs) / 60_000)).toEqual([15, 30, 360]);
  });
});
