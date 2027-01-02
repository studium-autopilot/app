/**
 * Studium of a law student (Staatsexamen, invented): counted in Leistungen on every text, the Orientierungsprüfung and the
 * Zwischenprüfung each with the semester the ordinance names and the last one, the plan's lectures beside the Leistungen.
 */
import {
  bundledCatalog,
  overallGrade,
  profileInCatalog,
  publishedCalendar,
  studyProgress,
  type ModuleState,
  type StudyData,
} from "@studium-autopilot/core";
import { describe, expect, it, vi } from "vitest";
import { renderUi } from "../../ui/testing/renderUi";
import { deadlinesLine, milestoneLabel } from "../../ui/text";

vi.mock("react-native", async () => (await import("../../ui/testing/rnMocks")).rnMocks.reactNative);
vi.mock("react-native-safe-area-context", async () => (await import("../../ui/testing/rnMocks")).rnMocks.safeArea);
vi.mock("expo-symbols", async () => (await import("../../ui/testing/rnMocks")).rnMocks.expoSymbols);
vi.mock("expo-haptics", async () => (await import("../../ui/testing/rnMocks")).rnMocks.expoHaptics);
vi.mock("expo-router", async () => (await import("../../ui/testing/rnMocks")).rnMocks.expoRouter);
vi.mock("expo-router/react-navigation", () => ({ useHeaderHeight: () => 0 }));
vi.mock("expo-font", () => ({ useFonts: () => [true, null] }));

import { planOf, semesterLine } from "../onboarding/planModel";
import { trackChoices } from "../settings/profileChoices";
import { gradeTile } from "../today/gradeTile";
import { GradeCard } from "./GradeCard";
import { journeyView, type MilestoneName } from "./journeyModel";
import { moduleRowParts } from "./moduleRowParts";
import { modelPlanGrid, planColumns } from "./semesterPlan";
import { moduleItems, orientationSlots, semesterGroups } from "./studyModel";
import { studyRuleGroups } from "./studyRules";
import { StudySummary } from "./StudySummary";

const law = bundledCatalog("stex-rechtswissenschaft-po2019");
const TODAY = "2026-12-29";
const passed = (...codes: string[]): ModuleState[] => codes.map((code) => ({ code, status: "passed" }));

function screens(modules: readonly ModuleState[] = [], studyStart = "WS 2026/27") {
  const profile = profileInCatalog(law, { programme: law.id, studyStart, track: "open", leaveSemesters: [] });
  const study = { catalog: law, modules, courses: [], calendar: publishedCalendar(), profile } as unknown as StudyData;
  const progress = studyProgress(study, TODAY);
  const name: MilestoneName = (kind, _part, index) => milestoneLabel(law, profile.track, kind, index);
  const items = moduleItems(study, progress.timeline);
  const view = journeyView(study, progress, TODAY, name);
  return {
    study,
    progress,
    view,
    groups: semesterGroups(study, progress, items),
    rules: studyRuleGroups(study, progress, name),
    columns: [
      ...planColumns(study, progress, name),
      ...modelPlanGrid(study, profile.track as string, progress.timeline),
    ],
    rows: items.map((item) => moduleRowParts(item, { unit: "proof", scale: law.grades })),
    summary: renderUi(<StudySummary study={study} progress={progress} plannedEcts={26} forecast={view.forecast} />, {
      width: 393,
      fontScale: 1,
    }).text(),
    grades: renderUi(<GradeCard study={study} />, { width: 393, fontScale: 1 }).text(),
  };
}

describe("Studium of a Staatsexamen", () => {
  it.each(["WS 2026/27", "SS 2026"])("never says ECTS nor promises an admission, for a start in %s", (studyStart) => {
    const graded: ModuleState[] = [
      { code: "StP", status: "passed", grade: 9.13 },
      { code: "UP SPB", status: "passed", grade: 11.47 },
    ];
    const all = law.modules.filter((m) => m.countsTowardDegree).map((m) => m.code);
    for (const modules of [[], graded, passed(...all)]) {
      const { study: _study, progress: _progress, ...said } = screens(modules, studyStart);
      const text = JSON.stringify(said, (key, value: unknown) => (key === "ects" ? undefined : value));
      expect(text).toContain("Leistung");
      expect(text).not.toMatch(/ECTS|Credit|\bCP\b/);
      expect(text).not.toMatch(/bist (du )?zugelassen|erlischt|verloren|Prüfungsanspruch/i);
    }
  });

  it("counts Leistungen in the summary as the app's own count, with both exams under them", () => {
    const { summary } = screens(passed("OP GL", "FB ZR I"));
    expect(summary).toContain("Leistungen2 / 26");
    expect(summary).toContain("App-Zählung");
    expect(summary).toContain("Orientierungsprüfung1 / 3Zwischenprüfung0 / 3");
    expect(screens(passed("ZP ZR", "ZP StR", "ZP ÖR")).summary).toContain("Zwischenprüfungbestanden");
  });

  it("calls one exam's points no Gesamtnote: it stands by its name until both are graded", () => {
    const university: ModuleState = { code: "UP SPB", status: "passed", grade: 11.47 };
    const { study, summary, grades } = screens([university]);
    expect(summary).toContain("Gesamtnotenoch keine GesamtnoteUni-Prüfung 11,47 Punkte");
    expect(grades).toContain("11,47 Punkte");
    expect(grades).not.toContain("Gesamtnote");
    expect(gradeTile(overallGrade(law, [university, ...passed("StP")], study.profile.track), 14, law.grades)).toEqual({
      value: "noch keine Gesamtnote",
      words: true,
      sub: "Uni-Prüfung 11,47 Punkte · 1 Note fehlt",
    });
  });

  it("fills two of three slots for three Klausuren without the Grundlagenfach", () => {
    const { study, progress } = screens(passed("OP ZR", "OP StR", "OP ÖR"));
    expect(orientationSlots(study, progress.ects.orientation!)).toEqual(["OP ZR", "OP StR", null]);
    // Once it is passed none stays empty, also with a field more than it asks for.
    for (const codes of [
      ["OP GL", "OP ZR", "OP ÖR"],
      ["OP GL", "OP ZR", "OP StR", "OP ÖR"],
    ]) {
      const done = screens(passed(...codes));
      expect(done.progress.ects.orientation?.met).toBe(true);
      expect(orientationSlots(done.study, done.progress.ects.orientation!)).toEqual(codes.slice(0, 3));
    }
    expect(progress.ects.orientation).toMatchObject({ met: false, ects: 2, required: 3 });
    expect(deadlinesLine(progress.ects)).toBe("OP 2 / 3 · ZP 0 / 3");
  });

  it("names the semester an exam is meant for before the last one, and only that once it is over", () => {
    const { view } = screens();
    expect(view.milestones.map((m) => [m.title, m.detail])).toEqual([
      ["Orientierungsprüfung", "vorgesehen bis 30.09.2027 · spätestens bis 31.03.2028 · 0 / 3 Leistungen"],
      ["Zwischenprüfung", "abzulegen bis 30.09.2028 · Wiederholung spätestens bis 30.09.2029 · 0 / 3 Leistungen"],
    ]);
    expect(view.next).toBe("Orientierungsprüfung: vorgesehen in 275 Tagen");
    expect(screens([], "WS 2025/26").view.milestones[0]?.detail).toBe("spätestens bis 31.03.2027 · 0 / 3 Leistungen");
    const failed = screens([{ code: "OP GL", status: "failed" }]).view.milestones[0];
    expect(failed?.detail).toBe("spätestens bis 30.09.2027 · 0 / 3 Leistungen");
    // In the second it may have been failed in the first or only now: both last days, neither as the student's own.
    const inSecond = screens([{ code: "OP GL", status: "failed" }], "SS 2026").view;
    expect(inSecond.next).toBe("Orientierungsprüfung: letzter Tag womöglich in 92 Tagen");
    expect(inSecond.milestones[0]?.detail).toBe(
      "Wiederholung nur im Fachsemester nach dem Fehlversuch: lag er im vorigen Fachsemester, bis 31.03.2027, sonst längstens bis 30.09.2027 · 0 / 3 Leistungen",
    );
    // In the third semester the app can't know when it was failed, so it calls no day the last.
    const later = screens([{ code: "OP GL", status: "failed" }], "WS 2025/26").view.milestones[0];
    expect(later?.detail).toBe(
      "Wiederholung nur im Fachsemester nach dem Fehlversuch, längstens bis 31.03.2027 · 0 / 3 Leistungen",
    );
  });

  it("measures a semester by what its plan has, and lists its lectures after the Leistungen", () => {
    const { view, groups } = screens(passed("OP GL"));
    expect(view.stations.slice(0, 3).map((s) => s.lines[1])).toEqual(["1 / 4 Leistungen", "9 geplant", "3 geplant"]);
    const first = groups[0]?.items.map((item) => item.module.code);
    expect(first?.slice(0, 4)).toEqual(["OP GL", "FB ZR I", "FB StR I", "FB ÖR I"]);
    expect(first).toContain("GK ZR I");
    const lecture = groups[0]!.items.find((item) => item.module.code === "GK ZR I")!;
    expect(moduleRowParts(lecture, { unit: "proof" }).value).toBeUndefined();
    // Ticked and set back to "offen" it stays there, once, not under "Ohne Semester".
    const reset = screens([{ code: "GK ZR I", status: "open" }]).groups;
    expect(reset.filter((g) => g.items.some((i) => i.module.code === "GK ZR I")).map((g) => g.key)).toEqual([
      "WS 2026/27",
    ]);
    expect(reset[0]?.items.filter((i) => i.module.code === "GK ZR I")).toHaveLength(1);
  });

  it("gives the exams, the admission and the count among the rules, each with its source", () => {
    const { rules } = screens();
    const titles = rules.map((group) => group.title);
    expect(titles).toEqual(expect.arrayContaining(["Zwischenprüfung", "Freiversuch", "Leistungen", "Gesamtnote"]));
    expect(titles).not.toContain("Variante wählen");
    for (const group of rules.filter((g) => g.title !== "Leistungen")) expect(group.lines[0]?.sources).toMatch(/§/);
  });

  it("weighs the state exam 70 and the university exam 30 percent, each graded or not", () => {
    const { grades } = screens([{ code: "StP", status: "passed", grade: 9.13 }]);
    expect(grades).toMatch(/Universitätsprüfung · 30\s%–0 \/ 1 Leistung benotet/);
    expect(grades).toMatch(/Staatsprüfung · 70\s%9,13.*1 \/ 1 Leistung benotet/);
  });

  it("draws the plan of the start the student picked and asks for no Variante", () => {
    expect(trackChoices(law)).toEqual([]);
    const plan = planOf({ catalog: law, profile: screens().study.profile }, "winter") ?? [];
    expect(plan.map((semester) => semester.n)).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
    expect(plan.every((semester) => semester.blocks.every((block) => block.size >= 1))).toBe(true);
    expect(plan.flatMap((semester) => semester.blocks).reduce((sum, block) => sum + block.ects, 0)).toBe(26);
    expect(semesterLine(plan, 7)).not.toContain("je nach");
  });
});
