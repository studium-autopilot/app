import type { Milestone, OrientationKind, OrientationStatus, StudyProgress } from "@studium-autopilot/core";
import { describe, expect, it } from "vitest";
import { milestoneLine } from "./journeyModel";

const status = (kind: OrientationKind): OrientationStatus => ({
  kind,
  ects: 30,
  required: 30,
  passed: [],
  met: true,
  deadline: "2027-09-30",
  resitGraceUntil: "2027-10-28",
});

// A degree of two parts: the Hauptfach's Orientierungsprüfung, the Nebenfach's module deadlines (invented).
const progress = {
  ects: {
    orientation: status("moduleDeadline"),
    parts: [{ orientation: status("orientationExam") }, { orientation: status("moduleDeadline") }],
  },
} as unknown as StudyProgress;

const met = (part?: number): Milestone => ({
  kind: "orientation",
  date: "2027-09-30",
  studySemester: 4,
  done: true,
  past: false,
  estimated: false,
  ...(part === undefined ? {} : { part }),
});

describe("milestoneLine", () => {
  it("says a part's met module deadlines are 'erfüllt' and its Orientierungsprüfung 'bestanden', as the path does", () => {
    // The tapped semester's Meilensteine said "bestanden" for met Fristmodule: they read the line without the part's kind.
    expect(milestoneLine(progress, met(1))).toBe("erfüllt");
    expect(milestoneLine(progress, met(0))).toBe("bestanden");
  });

  it("takes the track's kind for a milestone of no part", () => {
    expect(milestoneLine(progress, met())).toBe("erfüllt");
  });
});
