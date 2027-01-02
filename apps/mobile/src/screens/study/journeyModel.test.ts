import {
  bundledCatalog,
  profileInCatalog,
  publishedCalendar,
  studyProgress,
  type Milestone,
  type OrientationKind,
  type OrientationStatus,
  type StudyData,
  type StudyProgress,
} from "@studium-autopilot/core";
import { describe, expect, it } from "vitest";
import { milestoneLabel } from "../../ui/text";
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
    expect(milestoneLine(progress, met(1), "2026-12-29")).toBe("erfüllt");
    expect(milestoneLine(progress, met(0), "2026-12-29")).toBe("bestanden");
  });

  it("takes the track's kind for a milestone of no part", () => {
    expect(milestoneLine(progress, met(), "2026-12-29")).toBe("erfüllt");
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
  });
});

describe("Evangelische Theologie's Zwischenprüfung on the path (invented students)", () => {
  const catalog = bundledCatalog("evtheol-kirchlicher-abschluss-po2010");
  const shown = (studyStart: string, today: string) => {
    const profile = profileInCatalog(catalog, { programme: catalog.id, studyStart, track: "open", leaveSemesters: [] });
    const study = { catalog, modules: [], courses: [], calendar: publishedCalendar(), profile } as unknown as StudyData;
    const view = journeyView(study, studyProgress(study, today), today, (kind, _part, index) =>
      milestoneLabel(catalog, profile.track, kind, index),
    );
    return { exam: view.milestones.find((m) => m.kind === "furtherDeadline"), next: view.next };
  };

  it("says when it is meant for, when it is due and how far the languages move that, in semesters 1 and 6", () => {
    expect(shown("WS 2026/27", "2027-01-18")).toMatchObject({
      exam: {
        title: "Zwischenprüfung",
        state: "open",
        detail:
          "vorgesehen bis 30.09.2028 · spätestens bis 30.09.2029, mit nachgeholten Sprachen bis zu 2 Semester später · 0 / 12 ECTS",
      },
      next: "Zwischenprüfung: vorgesehen in 621 Tagen",
    });
    expect(shown("SS 2024", "2027-01-18").exam?.detail).toMatch(/^spätestens bis 31\.03\.2027, mit nachgeholten/);
  });

  it("calls it over, never missed, in semester 9", () => {
    expect(shown("WS 2022/23", "2027-01-18").exam).toMatchObject({ state: "passed", behind: true });
  });
});
