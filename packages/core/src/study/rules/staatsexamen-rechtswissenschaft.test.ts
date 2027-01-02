/**
 * The Staatsexamen Rechtswissenschaft (StudPrO 2019, JAPrO 2019) with invented students: complete plans for both starts, the
 * Orientierungsprüfung and Zwischenprüfung with their earlier and last semesters, and the total grade worked out by hand.
 */
import { describe, expect, it } from "vitest";
import { profileInCatalog, trackByStart, unitOf } from "../catalog/lookup";
import { bundledCatalog, PROGRAMMES } from "../catalog/registry";
import { isStateExam } from "../catalog/stateExam";
import type { ModuleState } from "../plan/status";
import type { StudyProfile } from "../profile";
import { retakeDeadline, withdrawalDeadline } from "../regulations/examDates";
import { examProcedureOf, studyRulesOf } from "../regulations/registry";
import { studyData } from "../testFixtures";
import { modelPlanColumns } from "../view/modelPlan";
import { studyProgress } from "../view/progress";
import { attemptsExhausted } from "../view/resitDue";
import { catalogIssues } from "./check";
import { ectsSummary } from "./ects";
import { overallGrade } from "./grade";
import { planCheck } from "./plan";
import type { ProgrammeCatalog, TrackRules } from "./types";

const ID = "stex-rechtswissenschaft-po2019";
const law = bundledCatalog(ID);
const TODAY = "2026-12-29";

const student = (fields: Partial<StudyProfile> = {}): StudyProfile =>
  profileInCatalog(law, { programme: ID, studyStart: "WS 2026/27", track: "open", leaveSemesters: [], ...fields });
const passed = (...codes: string[]): ModuleState[] => codes.map((code) => ({ code, status: "passed" }));
const data = (modules: readonly ModuleState[], fields: Partial<StudyProfile> = {}) =>
  studyData({ catalog: law, profile: student(fields), modules });
const summary = (modules: readonly ModuleState[], fields: Partial<StudyProfile> = {}) =>
  ectsSummary(data(modules, fields), TODAY);
const proofs = law.modules.filter((module) => module.countsTowardDegree).map((module) => module.code);

describe("Staatsexamen Rechtswissenschaft", () => {
  it("takes the plan of the term the student began in, whatever track is stored, and asks nobody", () => {
    expect(catalogIssues(law)).toEqual([]);
    expect(trackByStart(law)).toBe(true);
    expect(student().track).toBe("winter");
    expect(student({ studyStart: "SS 2027", track: "winter" }).track).toBe("summer");
    expect(student({ studyStart: null }).track).toBe("open");
    const ecoba = { studyStart: "SS 2027", track: "ba", leaveSemesters: [] };
    expect(profileInCatalog(bundledCatalog("ecoba-po2023"), ecoba)).toBe(ecoba);
    expect(studyProgress(data([]), TODAY).milestones.map((m) => m.kind)).not.toContain("chooseTrack");
  });

  it.each(["WS 2026/27", "SS 2027"])("counts every proof once for a start in %s", (studyStart) => {
    expect(proofs).toHaveLength(26);
    const done = summary(passed(...proofs), { studyStart });
    expect(done).toMatchObject({ earned: 26, total: 26, complete: true });
    expect(planCheck(law, passed(...proofs), [], student({ studyStart }).track).ok).toBe(true);
    // One proof short is not complete, whichever it is; a lecture never stands in for one.
    for (const left of proofs)
      expect(
        summary([...passed(...proofs.filter((code) => code !== left), "V SachenR")], { studyStart }).complete,
      ).toBe(false);
  });

  it("follows the Studienplan of each start", () => {
    const codes = (track: string, n: number) =>
      modelPlanColumns(law, track, [])[n - 1]?.cells.flatMap((cell) => (cell.kind === "module" ? [cell.code] : []));
    expect(codes("winter", 1)).toEqual(expect.arrayContaining(["OP GL", "FB ZR I", "GK ZR I", "V VerfGesch"]));
    expect(codes("summer", 1)).toEqual(expect.arrayContaining(["OP GL", "FB ZR I", "V VerfProzR", "V DtRGesch"]));
    expect(codes("winter", 2)).toContain("GK StR BT 1");
    expect(codes("summer", 2)).toContain("GK StR BT 2");
    for (const track of ["winter", "summer"]) {
      expect(codes(track, 2)).toEqual(expect.arrayContaining(["ÜA ZR", "ÜA StR"]));
      expect(codes(track, 3)).toContain("ÜA ÖR");
      expect([4, 5, 6].map((n) => codes(track, n)?.filter((code) => code.startsWith("ÜF")))).toEqual([
        ["ÜF StR"],
        ["ÜF ZR"],
        ["ÜF ÖR"],
      ]);
    }
  });

  it("passes the Orientierungsprüfung with the Grundlagenfach and Klausuren in two Übungen, never without it", () => {
    expect(summary(passed("OP ZR", "OP StR", "OP ÖR")).orientation).toMatchObject({ met: false, ects: 2, required: 3 });
    expect(summary(passed("OP GL", "OP ZR")).orientation?.met).toBe(false);
    expect(summary(passed("OP GL", "OP ZR", "OP ÖR")).orientation?.met).toBe(true);
  });

  it("dates both exams by study semesters: the one planned for and the last, later by a leave semester", () => {
    const { orientation, furtherDeadlines } = summary([]);
    expect(orientation).toMatchObject({ kind: "orientationExam", due: "2027-09-30", deadline: "2028-03-31" });
    expect(furtherDeadlines).toHaveLength(1);
    expect(furtherDeadlines?.[0]).toMatchObject({
      kind: "intermediateExam",
      required: 3,
      due: "2028-09-30",
      deadline: "2029-09-30",
    });
    const leave = summary([], { leaveSemesters: ["SS 2028"] });
    expect(leave.orientation?.deadline).toBe("2028-03-31");
    expect(leave.furtherDeadlines?.[0]).toMatchObject({ due: "2029-03-31", deadline: "2030-03-31" });
    const summer = summary([], { studyStart: "SS 2027" });
    expect(summer.orientation).toMatchObject({ due: "2028-03-31", deadline: "2028-09-30" });
    expect(summer.furtherDeadlines?.[0]).toMatchObject({ due: "2029-03-31", deadline: "2030-03-31" });
  });

  it("brings the Orientierungsprüfung's last day forward once a part failed: it repeats only in the next study semester", () => {
    const deadline = (state: Partial<ModuleState>, profile = {}, today = TODAY) =>
      ectsSummary(data([{ code: "OP GL", status: "failed", ...state }], profile), today).orientation?.deadline;
    // StudPrO § 3 (1), (2): failed in the first semester, so passed by the end of the second, not the third.
    expect(deadline({})).toBe("2027-09-30");
    expect(deadline({}, { leaveSemesters: ["SS 2027"] })).toBe("2028-03-31");
    expect(deadline({}, { studyStart: "SS 2026" })).toBe("2027-03-31");
    // Planning, registering or failing the repeat never shows a later day: the semester entered may be either exam's.
    for (const plannedSemester of ["WS 2026/27", "SS 2027", "WS 2027/28"])
      for (const attempt of [1, 2]) expect(deadline({ plannedSemester, attempt })).toBe("2027-09-30");
    expect(deadline({ status: "registered", attempt: 2 })).toBe("2027-09-30");
    expect(deadline({ status: "open", attempt: 2 })).toBe("2027-09-30");
    // Still open in the third semester, it was failed in the second: the rule's own last day.
    expect(deadline({}, {}, "2027-11-02")).toBe("2028-03-31");
    // On leave after the second semester the third is still to come, so the exam isn't missed.
    expect(deadline({}, { leaveSemesters: ["WS 2027/28"] }, "2027-11-02")).toBe("2028-09-30");
    expect(summary([{ code: "OP ZR", status: "failed" }]).orientation?.deadline).toBe("2028-03-31");
    expect(summary(passed("OP GL", "OP ZR", "OP StR")).orientation?.deadline).toBe("2028-03-31");
    // Only the first of these days is sure: whoever failed the part earlier than assumed has an earlier one.
    const assumed = (code: string, today = TODAY) =>
      ectsSummary(data([{ code, status: "failed" }]), today).orientation?.assumed;
    expect([assumed("OP GL"), assumed("OP GL", "2027-09-30")]).toEqual([undefined, undefined]);
    expect([assumed("OP GL", "2027-10-01"), assumed("OP ZR")]).toEqual([true, true]);
    expect(summary([]).orientation?.assumed).toBeUndefined();
    const failed = studyProgress(data([{ code: "OP GL", status: "failed" }]), TODAY).milestones[0];
    expect(failed).toMatchObject({ kind: "orientation", studySemester: 2, date: "2027-09-30" });
  });

  it("asks the Zwischenprüfung in all three fields, which a passed Übung doesn't replace", () => {
    const zp = (...codes: string[]) => summary(passed(...codes)).furtherDeadlines?.[0]?.met;
    expect(zp("ZP ZR", "ZP StR", "ÜA ÖR", "OP ÖR")).toBe(false);
    expect(zp("ZP ZR", "ZP StR", "ZP ÖR")).toBe(true);
  });

  it("marks both exams in the Studienverlauf, reached where their last part was passed", () => {
    const placed = passed("ZP ZR", "ZP StR", "ZP ÖR").map((state) => ({ ...state, plannedSemester: "WS 2025/26" }));
    const progress = studyProgress(data(placed, { studyStart: "SS 2025" }), TODAY);
    const kinds = progress.milestones.map((m) => m.kind);
    expect(kinds).toEqual(["orientation", "furtherDeadline", "degree"]);
    expect(progress.milestones[1]).toMatchObject({ index: 0, studySemester: 6, done: true, reached: "2026-03-31" });
    expect(progress.milestones[0]).toMatchObject({ studySemester: 3, done: false, past: true });
  });

  it("forecasts nothing from the pace of the proofs, only from what the student moved past the tenth semester", () => {
    const slow = data(passed("OP GL"), { studyStart: "WS 2024/25" });
    expect(studyProgress(slow, TODAY).journey.forecast.kind).toBe("regular");
    const late = [{ code: "StP", status: "planned", plannedSemester: "SS 2030" }] as const;
    expect(studyProgress(data(late, { studyStart: "WS 2024/25" }), TODAY).journey.forecast).toMatchObject({
      kind: "behind",
      cause: "plan",
      semestersNeeded: 12,
      ectsPerSemester: null,
    });
  });

  it("weighs the Staatsprüfung 70 and the Universitätsprüfung 30, cut after two decimals", () => {
    const graded = (code: string, grade: number): ModuleState => ({ code, status: "passed", grade });
    // JAPrO § 34 (2): 0,70 · 9,13 + 0,30 · 11,47 = 6,391 + 3,441 = 9,832 → 9,83. The Übungen count in neither.
    const both = [graded("StP", 9.13), graded("UP SPB", 11.47), graded("ÜF ZR", 4)];
    expect(overallGrade(law, both, "winter").grade).toBe(9.83);
    // 0,70 · 8,99 + 0,30 · 9,02 = 6,293 + 2,706 = 8,999 → 8,99: rounding would lift it to "vollbefriedigend" (9,00).
    expect(overallGrade(law, [graded("StP", 8.99), graded("UP SPB", 9.02)], "summer").grade).toBe(8.99);
  });

  it("claims no attempt limit where the ordinances set none, and dates neither withdrawal nor retake", () => {
    const procedure = examProcedureOf(ID)!;
    expect(attemptsExhausted(law, "ÜA ZR", { code: "ÜA ZR", status: "failed", attempt: 4 })).toBe(false);
    expect(withdrawalDeadline(procedure, "2027-02-08", "written")).toBeNull();
    expect(retakeDeadline(procedure, "WS 2026/27")).toBeNull();
  });

  it("never says ECTS, a promise of admission or that the right to be examined is lost, nor sells 26 as the ordinance's", () => {
    const { gaps: _gaps, unchecked: _unchecked, ...shown } = law;
    const texts = JSON.stringify([shown, studyRulesOf(ID), examProcedureOf(ID)], (key, value: unknown) =>
      key === "url" ? undefined : value,
    );
    // Values only: the fields themselves are called `ects`.
    const said = [...texts.matchAll(/:\s*"([^"]*)"/g)].map((match) => match[1] ?? "").join("\n");
    expect(said).not.toMatch(/ECTS|Leistungspunkt|zugelassen|Prüfungsanspruch|verlier|verloren|\b26\b/i);
    expect(said).toContain("Über die Zulassung entscheidet das Landesjustizprüfungsamt");
    expect(said.match(/Verlängerung auf Antrag möglich/g)).toHaveLength(2);
  });

  it("names a Staatsexamen by its id wherever the amounts aren't ECTS", () => {
    for (const { id } of PROGRAMMES) expect(isStateExam(id), id).toBe(unitOf(bundledCatalog(id)) !== "ects");
  });

  it("refuses a later exam that shares a module, comes due too late, or a start without a plan", () => {
    const winter = law.rules.winter as TrackRules;
    const [zp] = winter.furtherDeadlines ?? [];
    const broken: ProgrammeCatalog = {
      ...law,
      tracks: [{ id: "winter", name: "Winter", start: "winter" }],
      rules: {
        winter: { ...winter, furtherDeadlines: [{ ...zp!, modules: ["ZP ZR", "OP GL"], dueStudySemester: 6 }] },
      },
    };
    expect(catalogIssues(broken)).toEqual(
      expect.arrayContaining([
        "tracks by study start: one for winter and one for summer",
        "winter: deadline: OP GL already in an earlier one",
        "winter: deadline: due in study semester 6, not before the last one",
      ]),
    );
  });
});
