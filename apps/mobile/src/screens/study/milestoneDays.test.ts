import type { Milestone } from "@studium-autopilot/core";
import { describe, expect, it } from "vitest";
import { onePerDay } from "./milestoneDays";

const milestone = (part: number, date: string, done: boolean, reached?: string): Milestone => ({
  kind: "orientation",
  date,
  studySemester: 4,
  done,
  past: false,
  estimated: false,
  part,
  ...(reached ? { reached } : {}),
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
      },
    ]);
    const half = onePerDay([milestone(0, "2028-03-31", true, "2027-09-30"), milestone(1, "2028-03-31", false)]);
    expect(half).toHaveLength(1);
    expect(half[0]).toMatchObject({ done: false });
    expect(half[0]).not.toHaveProperty("reached");
    expect(half[0]).not.toHaveProperty("part");
  });

  it("keeps milestones of different days apart, each with its part", () => {
    const apart = [milestone(0, "2027-09-30", true, "2027-09-30"), milestone(1, "2028-03-31", false)];
    expect(onePerDay(apart)).toEqual(apart);
  });
});
