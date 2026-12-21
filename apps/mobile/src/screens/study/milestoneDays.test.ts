import type { Milestone, Sourced } from "@studium-autopilot/core";
import { describe, expect, it } from "vitest";
import { onePerDay } from "./milestoneDays";

const rule = (ref: string): Sourced => ({ sources: [{ doc: "BT", ref, kind: "ordinance" }] });

const milestone = (
  part: number,
  date: string,
  done: boolean | null,
  reached?: string,
  extra: Partial<Milestone> = {},
): Milestone => ({
  kind: "orientation",
  date,
  studySemester: 4,
  done,
  past: false,
  estimated: false,
  part,
  ...(reached ? { reached } : {}),
  ...extra,
});

describe("onePerDay", () => {
  it("shows two parts' Orientierungsprüfungen of one day as one: done once both are, reached when the last was", () => {
    expect(
      onePerDay([milestone(0, "2028-03-31", true, "2027-09-30"), milestone(1, "2028-03-31", true, "2028-03-31")]),
    ).toEqual([
      {
        kind: "orientation",
        date: "2028-03-31",
        studySemester: 4,
        done: true,
        past: false,
        estimated: false,
        reached: "2028-03-31",
        parts: [0, 1],
      },
    ]);
    const half = onePerDay([milestone(0, "2028-03-31", true, "2027-09-30"), milestone(1, "2028-03-31", false)]);
    expect(half).toHaveLength(1);
    expect(half[0]).toMatchObject({ done: false, parts: [0, 1] });
    expect(half[0]).not.toHaveProperty("reached");
    expect(half[0]).not.toHaveProperty("part");
  });

  it("keeps milestones of different days apart, each with its part", () => {
    const apart = [milestone(0, "2027-09-30", true, "2027-09-30"), milestone(1, "2028-03-31", false)];
    expect(onePerDay(apart)).toEqual(apart);
  });

  it("preserves done: null when merging done: null milestones such as studyAbroad", () => {
    const a: Milestone = {
      kind: "studyAbroad",
      date: "2027-10-01",
      studySemester: 5,
      done: null,
      past: true,
      estimated: false,
      part: 0,
    };
    const b: Milestone = {
      kind: "studyAbroad",
      date: "2027-10-01",
      studySemester: 5,
      done: null,
      past: true,
      estimated: false,
      part: 1,
    };
    const [merged] = onePerDay([a, b]);
    expect(merged?.done).toBeNull();
    expect(merged?.parts).toEqual([0, 1]);
  });

  it("keeps rules from all merged milestones instead of dropping the second part's rule", () => {
    const r0 = rule("§ 5");
    const r1 = rule("§ 7");
    const [both] = onePerDay([
      milestone(0, "2028-03-31", false, undefined, { rule: r0 }),
      milestone(1, "2028-03-31", false, undefined, { rule: r1 }),
    ]);
    expect(both?.rules).toEqual([r0, r1]);
    expect(both?.rule).toBeUndefined();
    const [secondOnly] = onePerDay([
      milestone(0, "2028-03-31", false),
      milestone(1, "2028-03-31", false, undefined, { rule: r1 }),
    ]);
    expect(secondOnly?.rule).toEqual(r1);
  });
});
