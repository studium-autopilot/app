import { describe, expect, it } from "vitest";
import { bundledCatalog } from "../catalog/registry";
import type { OrientationRule, ProgrammeCatalog, TrackRules } from "../rules/types";
import { OTHER_PROGRAMME } from "../catalog/other";
import { calendar, deadline, eventState, exam, profile, series, state, studyData } from "../testFixtures";
import { examOf, upcomingExams } from "./exams";
import { isRelevantEvent, visibleEvents } from "./relevance";

const today = "2026-12-11";
const orientationDeadline = deadline("2028-09-30", "Orientierungsprüfung: Frist", { orientationCohort: "WS 2026/27" });

function concerns(programme: string, track: string, studyStart = "WS 2026/27"): boolean {
  const data = {
    catalog: bundledCatalog(programme),
    calendar,
    profile: profile({ programme, track, studyStart }),
    modules: [],
  };
  return isRelevantEvent(orientationDeadline, data, today);
}

describe("isRelevantEvent", () => {
  it("brings the Orientierungsprüfung's deadline only to its cohort of a programme whose regulations have one", () => {
    expect(concerns("ecoba-po2023", "economics")).toBe(true);
    expect(concerns("ecoba-po2023", "economics", "SS 2027")).toBe(false);
    expect(concerns("nf-vwl-po2023", "standard")).toBe(true);
    // The Triple Degree has one too, which its catalog can't express (`unchecked`): the programme's other tracks say so.
    expect(concerns("bsc-ie-po2023", "tripleDegree")).toBe(true);
    for (const [programme, track] of [
      ["msc-economics-po2023", "standard"],
      ["med-wirtschaftswissenschaft-po2018", "withThesis"],
      ["bed-wiwi-po2015", "withoutThesis"],
      [OTHER_PROGRAMME, "all"],
    ] as const) {
      expect(concerns(programme, track), programme).toBe(false);
    }
    // Another department's programme with an Orientierungsprüfung of its own: the central deadline is the Fachbereich's.
    const elsewhere = {
      catalog: { ...bundledCatalog("ecoba-po2023"), department: "physik" },
      calendar,
      profile: profile({ track: "economics", studyStart: "WS 2026/27" }),
      modules: [],
    };
    expect(isRelevantEvent(orientationDeadline, elsewhere, today)).toBe(false);
  });

  it("never gives the Orientierungsprüfung's deadline to module deadlines, nor to a degree's part of another department", () => {
    const vwl = bundledCatalog("nf-vwl-po2023");
    const own = vwl.rules.standard?.orientation;
    if (!own) throw new Error("the Nebenfach VWL has an Orientierungsprüfung");
    const deadlines = { ...own, kind: "moduleDeadline" as const };
    const withRules = (
      catalog: ProgrammeCatalog,
      orientation: OrientationRule,
      parts?: TrackRules["parts"],
    ): ProgrammeCatalog => ({
      ...catalog,
      rules: { standard: { ...(catalog.rules.standard as TrackRules), orientation, ...(parts ? { parts } : {}) } },
    });
    const sees = (catalog: ProgrammeCatalog) =>
      isRelevantEvent(
        orientationDeadline,
        { catalog, calendar, profile: profile({ track: "standard", studyStart: "WS 2026/27" }), modules: [] },
        today,
      );
    expect(sees(withRules(vwl, deadlines))).toBe(false);
    // A degree made of parts: the Fachbereich's part with an Orientierungsprüfung brings it; module deadlines, or the same rule in
    // another department's part, don't.
    const part = (id: string, department: string) => ({ id, role: "minor" as const, name: id, department });
    const degree = (rules: [OrientationRule, OrientationRule], departments: [string, string]): ProgrammeCatalog => ({
      ...withRules(
        vwl,
        { ...own, kind: "moduleDeadline" },
        rules.map((orientation) => ({ track: "standard", blocks: [], totalEcts: 60, orientation })),
      ),
      composition: {
        frame: "krpo2021",
        parts: [part("hf-x-po2021", departments[0]), part("nf-vwl-po2023", departments[1])],
        missing: [],
      },
    });
    expect(sees(degree([deadlines, own], ["soziologie", "wiwi"]))).toBe(true);
    expect(sees(degree([own, deadlines], ["soziologie", "wiwi"]))).toBe(false);
    expect(sees(degree([deadlines, deadlines], ["wiwi", "wiwi"]))).toBe(false);
  });

  it("hides central exams and windows of catalog modules placed in another semester unless the student takes them then", () => {
    const baFirst = studyData({
      profile: profile({ track: "ba", studyStart: "WS 2026/27" }),
      events: [
        exam("2027-01-29", "J200", { title: "Prüfung J200 Privatrecht" }),
        exam("2027-01-30", "B180", { title: "Klausur B180 Jahresabschluss" }),
        exam("2027-02-05", "B250", { title: "Prüfung B250 Rechnungswesen und Steuern" }),
        exam("2027-02-09", "B220", { title: "Prüfung B220 Marketing" }),
      ],
    });
    // 1st-semester BA student sees B180 (1st sem), not J200/B250/B220 (3rd sem).
    expect(upcomingExams(baFirst, today, 5).map((e) => e.moduleCode)).toEqual(["B180"]);
    expect(isRelevantEvent(exam("2027-04-01", "B180", { resit: true }), baFirst, today)).toBe(true);

    // Next semester's Belegfrist for a 2nd-semester module counts, while its WS exam does not (even with an SS courseWindow).
    const ssWindow = deadline("2027-03-01", "Belegfrist B130", {
      moduleCode: "B130",
      registration: { kind: "course", from: "2027-03-01", until: "2027-03-20" },
      course: { semester: "SS 2027", kind: "lecture" },
      enrollsIn: { semester: "SS 2027", title: "B130" },
    });
    const withWindow = { ...baFirst, courseWindows: [ssWindow] };
    expect(isRelevantEvent(ssWindow, withWindow, today)).toBe(true);
    expect(isRelevantEvent(exam("2027-02-01", "B130"), withWindow, today)).toBe(false);

    // Taking J200 early (Alma, ILIAS, active status, or plannedSemester) or taking a focus elective in Alma/ILIAS brings its WS exam back.
    const j200Exam = exam("2027-01-29", "J200");
    expect(
      isRelevantEvent(
        j200Exam,
        { ...baFirst, almaSeries: [series("j200", { moduleCode: "J200", semester: "WS 2026/27" })] },
        today,
      ),
    ).toBe(true);
    expect(
      isRelevantEvent(
        j200Exam,
        { ...baFirst, memberships: [{ moduleCode: "J200", semester: "WS 2026/27", period: null }] },
        today,
      ),
    ).toBe(true);
    expect(isRelevantEvent(j200Exam, { ...baFirst, modules: [state("J200", { status: "running" })] }, today)).toBe(
      true,
    );
    expect(
      isRelevantEvent(
        j200Exam,
        { ...baFirst, modules: [state("J200", { status: "planned", plannedSemester: "WS 2026/27" })] },
        today,
      ),
    ).toBe(true);
    expect(
      isRelevantEvent(
        exam("2027-02-01", "B321"),
        { ...baFirst, almaSeries: [series("b321", { moduleCode: "B321", semester: "WS 2026/27" })] },
        today,
      ),
    ).toBe(true);

    // Postponing a 1st-semester module or scheduling an elective in a later semester hides its WS 2026/27 exam.
    expect(
      isRelevantEvent(
        exam("2027-02-10", "E101"),
        { ...baFirst, modules: [state("E101", { status: "planned", plannedSemester: "WS 2027/28" })] },
        today,
      ),
    ).toBe(false);
    expect(
      isRelevantEvent(
        exam("2027-02-01", "E313"),
        { ...baFirst, modules: [state("E313", { status: "planned", plannedSemester: "WS 2027/28" })] },
        today,
      ),
    ).toBe(false);
    expect(
      isRelevantEvent(
        exam("2027-02-01", "E313"),
        { ...baFirst, modules: [state("E313", { status: "planned" })] },
        today,
      ),
    ).toBe(true);
  });

  it("drops 1st-semester dates for a 3rd-semester student unless retaken, while keeping this semester's passed and retake exams", () => {
    const third = studyData({
      profile: profile({ track: "ba", studyStart: "WS 2025/26" }),
      memberships: [{ moduleCode: "B110", semester: "WS 2025/26", period: null }],
    });
    const b110Exam = exam("2027-02-06", "B110");
    const j200Exam = exam("2027-01-29", "J200");
    // Unentered 1st-sem module and old WS 2025/26 ILIAS course don't bring WS 2026/27 back; 3rd-sem J200 stays.
    expect(isRelevantEvent(b110Exam, third, today)).toBe(false);
    expect(isRelevantEvent(j200Exam, third, today)).toBe(true);
    // Passed in WS 2025/26 stays out; passed in WS 2026/27 or on a later attempt stays for exam history; failed/registered/own stay.
    expect(
      isRelevantEvent(
        b110Exam,
        { ...third, modules: [state("B110", { status: "passed", grade: 2.3, plannedSemester: "WS 2025/26" })] },
        today,
      ),
    ).toBe(false);
    expect(
      isRelevantEvent(
        b110Exam,
        { ...third, modules: [state("B110", { status: "passed", grade: 1.7, plannedSemester: "WS 2026/27" })] },
        today,
      ),
    ).toBe(true);
    expect(
      isRelevantEvent(
        b110Exam,
        {
          ...third,
          modules: [state("B110", { status: "passed", grade: 2.3, plannedSemester: "WS 2025/26", attempt: 2 })],
        },
        today,
      ),
    ).toBe(true);
    expect(isRelevantEvent(b110Exam, { ...third, modules: [state("B110", { status: "failed" })] }, today)).toBe(true);
    expect(isRelevantEvent(exam("2027-02-06", "B110", { source: "own" }), third, today)).toBe(true);

    // Passed outside the model semester without setting plannedSemester still keeps its written exam when Alma/ILIAS shows the course in that semester.
    const passedFromAlma = {
      ...third,
      modules: [state("B110", { status: "passed", grade: 2.0 })],
      almaSeries: [series("b110-ws26", { moduleCode: "B110", semester: "WS 2026/27" })],
      events: [b110Exam],
    };
    expect(examOf(passedFromAlma, "2027-02-10", "B110")?.event.id).toBe(b110Exam.id);

    // An explicitly ticked exam stays eligible in visibleEvents (unless hidden or cancelled) even if passed with an earlier plannedSemester.
    const tickedExam = exam("2027-02-06", "B110", { id: "central:b110-ticked" });
    const tickedData = {
      ...third,
      modules: [state("B110", { status: "passed", grade: 2.0, plannedSemester: "WS 2025/26" })],
      events: [tickedExam],
      eventStates: [eventState(tickedExam.id, { done: true })],
    };
    expect(visibleEvents(tickedData, "2027-02-10").map((e) => e.id)).toEqual([tickedExam.id]);
    expect(examOf(tickedData, "2027-02-10", "B110")?.event.id).toBe(tickedExam.id);
    expect(
      visibleEvents(
        { ...tickedData, eventStates: [eventState(tickedExam.id, { done: true, hidden: true })] },
        "2027-02-10",
      ),
    ).toEqual([]);
    expect(visibleEvents({ ...tickedData, events: [{ ...tickedExam, cancelled: true }] }, "2027-02-10")).toEqual([]);
  });
});
