import {
  bundledCatalog,
  type Milestone,
  type OrientationKind,
  type OrientationStatus,
  type StudyData,
  type StudyProgress,
} from "@studium-autopilot/core";
import { describe, expect, it } from "vitest";
import { journeyView, milestoneLine, milestoneMeta, milestoneOrientation } from "./journeyModel";
import { onePerDay } from "./milestoneDays";

const status = (kind: OrientationKind, ects = 30, required = 30, met = true): OrientationStatus => ({
  kind,
  ects,
  required,
  passed: [],
  met,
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

  it("combines only the merged parts' orientations without lumping in a third part, and keeps both rules", () => {
    const threeParts = {
      ects: {
        orientation: status("moduleDeadline", 12, 30, false),
        parts: [
          { orientation: status("orientationExam", 6, 12, false) },
          { orientation: status("orientationExam", 0, 12, false) },
          { orientation: status("moduleDeadline", 6, 6, true) },
        ],
      },
    } as unknown as StudyProgress;
    const [merged] = onePerDay([
      {
        kind: "orientation",
        date: "2028-03-31",
        studySemester: 4,
        done: false,
        past: false,
        estimated: false,
        part: 0,
        rule: { sources: [{ doc: "BT 1", ref: "§ 5", kind: "ordinance" }] },
      },
      {
        kind: "orientation",
        date: "2028-03-31",
        studySemester: 4,
        done: false,
        past: false,
        estimated: false,
        part: 1,
        rule: { sources: [{ doc: "BT 2", ref: "§ 7", kind: "ordinance" }] },
      },
    ]);
    expect(milestoneOrientation(threeParts, merged!)).toMatchObject({
      kind: "orientationExam",
      ects: 6,
      required: 24,
      met: false,
    });
    const meta = milestoneMeta(merged!).replace(/\u00a0/g, " ");
    expect(meta).toContain("laut § 5 BT 1");
    expect(meta).toContain("laut § 7 BT 2");
  });

  it("keeps merged past studyAbroad milestones as option rather than missed", () => {
    const study = { catalog: bundledCatalog("ecoba-po2023"), profile: { track: "economics" } } as unknown as StudyData;
    const prog = {
      ects: { total: 180, complete: false, orientation: null },
      timeline: { beforeStart: false },
      afterEnd: false,
      semesters: [],
      journey: {
        day: 400,
        totalDays: 1096,
        daysLeft: 696,
        forecast: { kind: "onTrack", end: "2029-09-30", estimated: false },
        stations: [
          {
            entry: {
              semester: { name: "WS 2027/28", start: "2027-10-01", end: "2028-03-31" },
              studySemester: 5,
              leave: false,
            },
            extra: false,
          },
        ],
      },
      milestones: [
        {
          kind: "studyAbroad",
          date: "2027-10-01",
          studySemester: 5,
          done: null,
          past: true,
          estimated: false,
          part: 0,
        },
        {
          kind: "studyAbroad",
          date: "2027-10-01",
          studySemester: 5,
          done: null,
          past: true,
          estimated: false,
          part: 1,
        },
      ],
    } as unknown as StudyProgress;
    const view = journeyView(study, prog, "2028-01-01", (kind) => kind);
    expect(view.milestones).toHaveLength(1);
    expect(view.milestones[0]?.state).toBe("option");
    // One subject asks for the semester abroad, the other only recommends it: it isn't "freiwillig" any more.
    const [recommended, other] = prog.milestones;
    const merged = onePerDay([recommended!, { ...other!, compulsory: true }]);
    expect(milestoneMeta(merged[0]!)).toBe("Pflicht, meist in diesem Semester");
    const asked = { ...prog, milestones: [recommended!, { ...other!, compulsory: true as const }] };
    expect(journeyView(study, asked, "2027-09-01", (kind) => kind).milestones[0]?.state).not.toBe("option");
  });
});
