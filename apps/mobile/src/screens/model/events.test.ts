import { deadlines } from "@studium-autopilot/core";
import { describe, expect, it } from "vitest";
import { REENROLMENT, registrationStudy } from "../dates/testing/registrationStudy";
import { deadlineWhen } from "./events";

const when = (today: string, startMinute?: number) => {
  const event = { ...REENROLMENT, ...(startMinute !== undefined ? { startMinute } : {}) };
  return deadlines(registrationStudy([], [event]), today).map((deadline) => deadlineWhen(deadline, today));
};

describe("deadlineWhen", () => {
  it("says that a coming window opens, never its opening day as if it were due then", () => {
    expect(when("2027-01-14")).toEqual(["öffnet morgen · bis Mo 15.02."]);
    expect(when("2027-01-14", 16 * 60)).toEqual(["öffnet morgen, 16:00 · bis Mo 15.02."]);
    expect(when("2027-01-15")).toEqual(["läuft · bis Mo 15.02."]);
  });
});
