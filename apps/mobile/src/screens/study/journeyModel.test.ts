import {
  bundledCatalog,
  catalogOf,
  publishedCalendar,
  studyProgress,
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
  it("names the last day to ask for the next PO", () => {
    const change: Milestone = { ...met(), kind: "poChange", date: "2027-03-31", done: null };
    expect(milestoneLine(progress, change)).toBe("auf Antrag bis 31.03.2027");
  });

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
  });
});

describe("the last day to change the PO in a degree made of parts", () => {
  const TODAY = "2027-01-02";
  const steps = (major: string, minor: string) => {
    const profile = {
      programme: major,
      parts: [major, minor],
      studyStart: "WS 2025/26",
      track: "open",
      leaveSemesters: [],
    };
    const study = {
      catalog: catalogOf(profile as unknown as Parameters<typeof catalogOf>[0]),
      modules: [],
      courses: [],
      calendar: publishedCalendar(),
      profile,
    } as unknown as StudyData;
    const name = (kind: string, part?: number) =>
      part === undefined ? kind : `${kind} ${study.catalog.composition?.parts[part]?.name}`;
    return journeyView(study, studyProgress(study, TODAY), TODAY, name).milestones.filter((m) => m.kind === "poChange");
  };

  it("is one step for two subjects due on one day, which names both", () => {
    const [one, ...others] = steps("hf-allgemeine-rhetorik-po2023", "nf-philosophie-po2021");
    expect(others).toEqual([]);
    expect(one).toMatchObject({ date: "2027-03-31", title: "poChange", state: "option" });
    expect(one!.detail).toMatch(/^Allgemeine Rhetorik, Philosophie · auf Antrag bis 31\.03\.2027 · laut/);
  });

  it("is a step per subject on two days, each with its name and a key of its own", () => {
    const both = steps("hf-philosophie-po2021", "nf-allgemeine-rhetorik-po2023");
    expect(both.map(({ title, date }) => [title, date])).toEqual([
      ["poChange Allgemeine Rhetorik", "2027-03-31"],
      ["poChange Philosophie", "2027-09-30"],
    ]);
    expect(new Set(both.map(({ key }) => key)).size).toBe(2);
  });
});
