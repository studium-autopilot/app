/** What an assistant is told about a Staatsexamen Medizin or Zahnmedizin (invented students): each state exam by name, and that a day without entries isn't a free one. */
import { describe, expect, it } from "vitest";
import { agentModules, agentProfile, agentProgress } from "../../../core/src/agent/progress";
import { profileInCatalog } from "../../../core/src/study/catalog/lookup";
import { bundledCatalog } from "../../../core/src/study/catalog/registry";
import { studyData } from "../../../core/src/study/testFixtures";
import { NOTES } from "../notes";
import { callTool, demoSnapshotAt, recordOf, testHandler, withAppParts } from "../testing";

const TODAY = "2027-01-02";

async function answer(programme: string, tool: string) {
  const catalog = bundledCatalog(programme);
  const profile = profileInCatalog(catalog, { programme, studyStart: "WS 2026/27", track: "open", leaveSemesters: [] });
  const data = studyData({ catalog, profile, modules: [] });
  const snapshot = {
    ...withAppParts(await demoSnapshotAt()),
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

  it("is told that Zahnmedizin forms no Gesamtnote, and its first proof is due", async () => {
    const { milestones, note } = await answer("stex-zahnmedizin-po2022", "study_progress");
    expect(note).toContain(NOTES.noGesamtnote);
    expect(milestones).toContainEqual(expect.objectContaining({ kind: "firstProof", date: "2027-09-30" }));
    expect(milestones).toContainEqual(expect.objectContaining({ kind: "stateExamLatest", part: "Z1" }));
  });
});

describe("a student of a degree two universities run together", () => {
  it.each(["overview", "timetable", "dates", "documents"])("is told by %s what may be missing", async (tool) => {
    expect((await answer("bsc-medizintechnik-po2025", tool)).note).toMatch(
      /Universität Stuttgart.*C@MPUS.*registered in Alma.*Never call a day without entries free.*without documents/,
    );
    const nursing = (await answer("bsc-pflege-po2025", tool)).note;
    expect(nursing).toMatch(/Hochschule Esslingen.*Praxiseinsätze and files may be missing here/);
    expect(nursing).not.toMatch(/are in Hochschule|registered in Alma/);
    expect((await answer("bsc-informatik-po2021", tool)).note ?? "").not.toContain("free");
  });
});

it("tells a student of theology what moves the Zwischenprüfung, and never what a missed one means", async () => {
  const { milestones, orientation, note } = await answer("evtheol-diplom-po2019", "study_progress");
  expect(orientation).toBeUndefined();
  expect(milestones).toContainEqual(expect.objectContaining({ kind: "intermediateExam", date: "2029-09-30" }));
  expect(note).toContain(NOTES.languageSemesters);
  expect(note).not.toContain(NOTES.intermediateExam);
});
