/**
 * `study_progress` of a Staatsexamen counts `proofs`: an assistant must never read the app's count of Leistungen as ECTS or as a
 * word on the admission (docs/connector.md). Invented student.
 */
import { describe, expect, it } from "vitest";
import { agentModules, agentProfile, agentProgress } from "../../../core/src/agent/progress";
import { bundledCatalog } from "../../../core/src/study/catalog/registry";
import { profileInCatalog } from "../../../core/src/study/catalog/lookup";
import type { ModuleState } from "../../../core/src/study/plan/status";
import { studyData } from "../../../core/src/study/testFixtures";
import { NOTES } from "../notes";
import { callTool, demoSnapshotAt, recordOf, testHandler } from "../testing";

const TODAY = "2026-12-29";

async function answer(
  args: Record<string, unknown> = {},
  more: readonly ModuleState[] = [],
  studyStart = "WS 2025/26",
) {
  const catalog = bundledCatalog("stex-rechtswissenschaft-po2019");
  const profile = profileInCatalog(catalog, {
    programme: catalog.id,
    studyStart,
    track: "open",
    leaveSemesters: [],
  });
  const data = studyData({ catalog, profile, modules: [{ code: "OP GL", status: "passed", grade: 9 }, ...more] });
  const snapshot = {
    ...(await demoSnapshotAt()),
    profile: agentProfile(data, TODAY),
    modules: agentModules(data),
    progress: agentProgress(data, TODAY),
  };
  const { handle } = await testHandler({ load: { kind: "ok", record: recordOf(snapshot) } });
  const text = (await callTool(handle, "study_progress", args)).content[0]?.text ?? "{}";
  return { text, body: JSON.parse(text) as Record<string, unknown> };
}

describe("study_progress of a Staatsexamen", () => {
  it("counts proofs, says whose count it is, and has no ects field at all", async () => {
    const { text, body } = await answer();
    expect(body.proofs).toMatchObject({ done: 1, required: 26 });
    expect(body.orientation).toMatchObject({
      kind: "orientierungspruefung",
      proofs: 1,
      required: 3,
      due: "2027-03-31",
    });
    expect(text).not.toContain('"ects"');
    expect(body.note).toContain(NOTES.proofs);
  });

  it("names the Zwischenprüfung as a milestone of its own", async () => {
    const { body } = await answer();
    expect(body.milestones).toContainEqual(
      expect.objectContaining({ kind: "intermediateExam", date: "2028-09-30", state: "open" }),
    );
    expect(body.note).toContain("Zwischenprüfung by the end of study semester 4");
  });

  it("calls a failed part's last day uncertain only from the second study semester on", async () => {
    const failed = [{ code: "OP ZR", status: "failed" }] as const;
    expect((await answer({}, failed)).body.note).toContain(NOTES.orientationRepeat);
    const first = await answer({}, failed, "WS 2026/27");
    expect(first.body.orientation).toMatchObject({ due: "2027-09-30" });
    expect(first.body.note).not.toContain(NOTES.orientationRepeat);
    expect(NOTES.intermediateExam).not.toContain("failed");
  });

  it("gives no Gesamtnote while one of the two exams has no grade, and says so", async () => {
    const university = { code: "UP SPB", status: "passed", grade: 11.47 } as const;
    const { body } = await answer({}, [university]);
    expect(body.grade).not.toHaveProperty("current");
    expect(body.modules).toContainEqual(expect.objectContaining({ code: "UP SPB", grade: 11.47 }));
    expect(body.note).toContain(NOTES.examsApart);
    const both = await answer({}, [university, { code: "StP", status: "passed", grade: 9.13 }]);
    expect(both.body.grade).toMatchObject({ current: 9.83, scale: "punkte" });
    expect(both.body.note).not.toContain(NOTES.examsApart);
  });

  it("keeps it so for a module asked for by name", async () => {
    const { text, body } = await answer({ module: "OP GL" });
    expect(body.modules).toMatchObject([{ code: "OP GL", proofs: 1, grade: 9, scale: "punkte" }]);
    expect(text).not.toContain('"ects"');
  });
});
