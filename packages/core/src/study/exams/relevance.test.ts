import { describe, expect, it } from "vitest";
import type { CourseSeries, StudyEvent } from "../../events/types";
import { bundledCatalog } from "../catalog/registry";
import type { ModuleState } from "../plan/status";
import type { CourseMembership } from "../rules/semesterModules";
import { inPlan } from "../rules/track";
import { catalog, deadline, exam, profile, series, state, studyData } from "../testFixtures";
import { allExams } from "./exams";
import { registrations } from "./registrations";
import { isRelevantEvent } from "./relevance";

const today = "2026-11-09";
const outside = catalog.modules.find((module) => !inPlan(catalog, module, undefined, profile().track));

describe("isRelevantEvent", () => {
  it("has a module outside the default plan to test with", () => {
    expect(outside).toBeDefined();
  });

  it("hides a central event about a module outside the plan", () => {
    const event = deadline("2026-11-20", "Abgabe", { source: "central", moduleCode: outside!.code });
    expect(isRelevantEvent(event, { catalog, profile: profile(), modules: [] }, today)).toBe(false);
  });

  it("keeps an ILIAS deadline even when its module is outside the plan", () => {
    const event = deadline("2026-11-20", "Abgabe", { id: "ilias:x", source: "ilias", moduleCode: outside!.code });
    expect(isRelevantEvent(event, { catalog, profile: profile(), modules: [] }, today)).toBe(true);
  });

  it("drops cancelled ILIAS deadlines", () => {
    const event = deadline("2026-11-20", "Abgabe", { id: "ilias:y", source: "ilias", cancelled: true });
    expect(isRelevantEvent(event, { catalog, profile: profile(), modules: [] }, today)).toBe(false);
  });
});

// Verifier 05.12. (P025): the central data carry every programme's exam plan, and a code outside the student's catalog counted
// as theirs, so a first-semester EcoBA student saw the Master exams and their windows, and a Master student the Bachelor ones.
describe("central dates of a module outside the student's catalog", () => {
  const now = "2026-12-05";
  const ecoba = bundledCatalog("ecoba-po2023");
  const economics = bundledCatalog("msc-economics-po2023");
  // E424 is a Master module, B321 a Bachelor one (EcoBA, IBA, IE); each is missing from the other catalog.
  const dates = (code: string): StudyEvent[] => [
    exam("2027-02-03", code, { id: `central:pruefungsplan-${code}-ht`, topic: "required" }),
    deadline("2026-11-01", `Prüfungsanmeldung ${code}`, {
      id: `central:pruefungsplan-${code}-ht-anmeldung`,
      topic: "required",
      moduleCode: code,
      end: "2026-12-09",
      registration: { kind: "exam", from: "2026-11-01", until: "2026-12-09" },
    }),
  ];
  type Extra = { modules?: ModuleState[]; courseWindows?: StudyEvent[]; almaSeries?: CourseSeries[]; memberships?: CourseMembership[] };
  const student = (programme: "ecoba-po2023" | "msc-economics-po2023", code: string, extra: Extra = {}) =>
    studyData({
      catalog: programme === "ecoba-po2023" ? ecoba : economics,
      profile: profile({ programme, studyStart: "WS 2026/27", track: "open" }),
      events: dates(code),
      ...extra,
    });
  const shown = (data: ReturnType<typeof student>) => ({
    exams: allExams(data, now).map((e) => e.event.id),
    windows: registrations(data, now, { horizon: "2027-04-30" }).flatMap((row) => row.eventIds),
  });

  it("has the codes outside the other catalog", () => {
    expect(ecoba.modules.some((m) => m.code === "E424")).toBe(false);
    expect(economics.modules.some((m) => m.code === "B321")).toBe(false);
    expect(ecoba.modules.some((m) => m.code === "B321")).toBe(true);
  });

  it("shows a first-semester EcoBA student no Master exam or window", () => {
    expect(shown(student("ecoba-po2023", "E424"))).toEqual({ exams: [], windows: [] });
  });

  it("shows an M.Sc. Economics student no Bachelor exam or window", () => {
    expect(shown(student("msc-economics-po2023", "B321"))).toEqual({ exams: [], windows: [] });
  });

  it("shows them to a student who takes the module: a status kept from a programme change, or their Alma course's window", () => {
    const ids = { exams: ["central:pruefungsplan-B321-ht"], windows: ["central:pruefungsplan-B321-ht-anmeldung"] };
    for (const status of ["planned", "registered", "running", "failed"] as const)
      expect(shown(student("msc-economics-po2023", "B321", { modules: [state("B321", { status })] }))).toEqual(ids);
    expect(shown(student("msc-economics-po2023", "B321", { modules: [state("B321")] }))).toEqual({ exams: [], windows: [] });
    const almaWindow = deadline("2026-10-01", "Brand Management", {
      id: "central:enrollment/b321",
      moduleCode: "B321",
      registration: { kind: "course", from: "2026-10-01", until: "2026-10-20" },
      course: { semester: "WS 2026/27", kind: "lecture" },
    });
    expect(shown(student("msc-economics-po2023", "B321", { courseWindows: [almaWindow] })).exams).toEqual(ids.exams);
  });

  it("still shows a catalog module the student planned", () => {
    expect(shown(student("ecoba-po2023", "B321", { modules: [state("B321", { status: "planned" })] }))).toEqual({
      exams: ["central:pruefungsplan-B321-ht"],
      windows: ["central:pruefungsplan-B321-ht-anmeldung"],
    });
  });

  // Verifier 06.12. (U11-V1, P051): a Master student with Bachelor conditions (Auflagen) or an M.Ed. elective takes such modules
  // mostly through courses without a window (B110, S100), and the app can't give an outside module a status, so their exams went.
  describe("a course of it in the student's own Alma timetable or ILIAS courses", () => {
    const lecture = (semester: string) => series("alma:b110", { source: "alma", moduleCode: "B110", kind: "lecture", title: "B110 Einführung in die BWL", semester });
    const membership = (semester: string | null, period: CourseMembership["period"] = null): CourseMembership => ({ moduleCode: "B110", semester, period });
    const ids = { exams: ["central:pruefungsplan-B110-ht"], windows: ["central:pruefungsplan-B110-ht-anmeldung"] };
    const none = { exams: [], windows: [] };

    it("has B110 outside the M.Sc. Economics catalog", () => {
      expect(economics.modules.some((m) => m.code === "B110")).toBe(false);
    });

    it("shows an outside module's exam and window to a student whose Alma timetable lists a course of it without a window", () => {
      expect(shown(student("msc-economics-po2023", "B110", { almaSeries: [lecture("WS 2026/27")] }))).toEqual(ids);
      expect(shown(student("msc-economics-po2023", "B110"))).toEqual(none);
      expect(shown(student("msc-economics-po2023", "B110", { almaSeries: [{ ...lecture("WS 2026/27"), moduleCode: "B180" }] }))).toEqual(none);
    });

    it("counts a course for its semester and the ones next to it, not for one of years before", () => {
      const resit = (semester: string) =>
        allExams(studyData({ ...student("msc-economics-po2023", "B110", { almaSeries: [lecture(semester)] }), events: [exam("2027-04-02", "B110", { resit: true })] }), now).length;
      expect(resit("WS 2026/27")).toBe(1);
      expect(resit("SS 2027")).toBe(1);
      expect(resit("SS 2026")).toBe(0);
      expect(shown(student("msc-economics-po2023", "B110", { almaSeries: [lecture("WS 2023/24")] }))).toEqual(none);
    });

    it("shows them to a member of an ILIAS course or group of it this semester, not of an old one or one of no known semester", () => {
      expect(shown(student("msc-economics-po2023", "B110", { memberships: [membership("WS 2026/27")] }))).toEqual(ids);
      expect(shown(student("msc-economics-po2023", "B110", { memberships: [membership(null, { start: "2026-10-12", end: "2027-03-31" })] }))).toEqual(ids);
      expect(shown(student("msc-economics-po2023", "B110", { memberships: [membership("WS 2024/25")] }))).toEqual(none);
      expect(shown(student("msc-economics-po2023", "B110", { memberships: [membership(null)] }))).toEqual(none);
    });
  });

  // Verifier 06.12. (U11-R2-1, P076): a first-semester Master student is still a member of their last Bachelor semester's ILIAS
  // courses and may still have its Alma series; the semester before counted, so B321 and eight more modules brought back their
  // WS 2026/27 exams and windows.
  describe("a course of a semester before the student's study start", () => {
    const b321 = (semester: string) => series("alma:b321", { source: "alma", moduleCode: "B321", kind: "lecture", title: "B321 Brand Management", semester });
    const member = (semester: string): CourseMembership => ({ moduleCode: "B321", semester, period: null });
    const ids = { exams: ["central:pruefungsplan-B321-ht"], windows: ["central:pruefungsplan-B321-ht-anmeldung"] };
    const lastBachelorSemester = { almaSeries: [b321("SS 2026")], memberships: [member("SS 2026")] };

    it("brings back none of the module's dates in the first semester", () => {
      expect(shown(student("msc-economics-po2023", "B321", lastBachelorSemester))).toEqual({ exams: [], windows: [] });
      expect(shown(student("msc-economics-po2023", "B321", { almaSeries: [b321("SS 2026")] }))).toEqual({ exams: [], windows: [] });
      expect(shown(student("msc-economics-po2023", "B321", { memberships: [member("SS 2026")] }))).toEqual({ exams: [], windows: [] });
    });

    it("still counts a course of the first semester itself", () => {
      expect(shown(student("msc-economics-po2023", "B321", { ...lastBachelorSemester, almaSeries: [b321("SS 2026"), b321("WS 2026/27")] }))).toEqual(ids);
      expect(shown(student("msc-economics-po2023", "B321", { memberships: [member("WS 2026/27")] }))).toEqual(ids);
    });

    it("keeps the semester rule alone while no study start is entered", () => {
      const unknownStart = { ...student("msc-economics-po2023", "B321", lastBachelorSemester), profile: profile({ programme: "msc-economics-po2023", studyStart: null, track: "open" }) };
      expect(shown(unknownStart)).toEqual(ids);
    });
  });
});
