/** What an assistant is told about a Staatsexamen Medizin or Zahnmedizin (invented students): each state exam by name, and that a day without entries isn't a free one. */
import { describe, expect, it } from "vitest";
import { agentModules, agentProfile, agentProgress } from "../../../core/src/agent/progress";
import { profileInCatalog } from "../../../core/src/study/catalog/lookup";
import { bundledCatalog } from "../../../core/src/study/catalog/registry";
import type { ModuleState } from "../../../core/src/study/plan/status";
import { studyData } from "../../../core/src/study/testFixtures";
import { NOTES } from "../notes";
import { callTool, demoSnapshotAt, recordOf, testHandler } from "../testing";

const TODAY = "2027-01-02";

async function answer(programme: string, tool: string, modules: readonly ModuleState[] = []) {
  const catalog = bundledCatalog(programme);
  const profile = profileInCatalog(catalog, { programme, studyStart: "WS 2026/27", track: "open", leaveSemesters: [] });
  const data = studyData({ catalog, profile, modules });
  const snapshot = {
    ...(await demoSnapshotAt()),
    profile: agentProfile(data, TODAY),
    modules: agentModules(data),
    progress: agentProgress(data, TODAY),
  };
  const { handle } = await testHandler({ load: { kind: "ok", record: recordOf(snapshot) } });
  return JSON.parse((await callTool(handle, tool, {})).content[0]?.text ?? "{}") as Record<string, unknown>;
}

describe("a student of medicine or dentistry", () => {
  it.each(["overview", "timetable", "dates"])("is told by %s where the timetable and the exams are", async (tool) => {
    const medicine = await answer("stex-humanmedizin-po2016", tool);
    expect(medicine.note).toMatch(/Moses-Med.*SIMED.*never call a day without entries free/);
    expect((await answer("stex-zahnmedizin-po2022", tool)).note).toContain("ZAMED");
    expect((await answer("stex-rechtswissenschaft-po2019", tool)).note ?? "").not.toContain("free");
  });

  it("gets each application under its exam's name", async () => {
    const { milestones, note } = await answer("stex-humanmedizin-po2016", "study_progress");
    const applications = (milestones as { kind: string }[]).filter((m) => m.kind === "stateExamApplication");
    expect(applications).toMatchObject([
      { part: "M1", date: "2028-06-10" },
      { part: "M2", date: "2031-06-10" },
      { part: "M3", date: "2032-06-10" },
    ]);
    expect(note).toContain(NOTES.stateExams);
    expect(note).not.toContain(NOTES.noGesamtnote);
  });

  it("gets M1 and M2 as they are, never their mean as a Gesamtnote", async () => {
    const graded = (code: string, grade: number): ModuleState => ({ code, status: "passed", grade });
    const two = [graded("HM-M1", 2.5), graded("HM-M2", 2)];
    const { grade, note } = await answer("stex-humanmedizin-po2016", "study_progress", two);
    expect(JSON.stringify(grade)).not.toMatch(/"(?:current|mean)"/);
    expect(note).toContain(NOTES.examsApart);
    const all = await answer("stex-humanmedizin-po2016", "study_progress", [...two, graded("HM-M3", 1)]);
    expect(all.grade).toMatchObject({ current: 1.83 });
  });

  it("is told that Zahnmedizin forms no Gesamtnote, and its first proof is due", async () => {
    const { milestones, note } = await answer("stex-zahnmedizin-po2022", "study_progress");
    expect(note).toContain(NOTES.noGesamtnote);
    expect(milestones).toContainEqual(expect.objectContaining({ kind: "firstProof", date: "2027-09-30" }));
    expect(milestones).toContainEqual(expect.objectContaining({ kind: "stateExamLatest", part: "Z1" }));
  });
});
