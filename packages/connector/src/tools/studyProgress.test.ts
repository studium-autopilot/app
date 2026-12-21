/** `study_progress`'s result shape for what a degree's regulations set, on invented snapshots. */
import type { AgentSnapshot, PartRole } from "@studium-autopilot/core";
import { describe, expect, it } from "vitest";
import { callTool, demoSnapshotAt, recordOf, testHandler } from "../testing";
import { NOTES } from "../notes";

type Progress = AgentSnapshot["progress"];

async function progressOf(change: (progress: Progress) => Progress): Promise<Record<string, unknown>> {
  const demo = await demoSnapshotAt();
  const snapshot: AgentSnapshot = { ...demo, progress: change(demo.progress) };
  const { handle } = await testHandler({ load: { kind: "ok", record: recordOf(snapshot) } });
  const result = await callTool(handle, "study_progress", {});
  expect(result.isError).toBeFalsy();
  return result.structuredContent as Record<string, unknown>;
}

const ORIENTATION = { met: false, ects: 6, required: 18, deadline: "2027-03-31" } as const;

describe("study_progress orientation", () => {
  it("says module deadlines a Besonderer Teil sets apart from an Orientierungsprüfung", async () => {
    const out = await progressOf((progress) => ({
      ...progress,
      orientation: { ...ORIENTATION, kind: "moduleDeadline" },
    }));
    expect(out.orientation).toEqual({
      kind: "module_deadlines",
      status: "open",
      ects: 6,
      required: 18,
      due: "2027-03-31",
      note: NOTES.moduleDeadlines,
    });
    expect(NOTES.moduleDeadlines).toMatch(/^Not an Orientierungsprüfung/);
  });

  it("reads an app's orientation without a kind, from before kinds, as the Orientierungsprüfung it always was", async () => {
    const out = await progressOf((progress) => ({ ...progress, orientation: { ...ORIENTATION, met: true } }));
    expect(out.orientation).toEqual({
      kind: "orientierungspruefung",
      status: "met",
      ects: 6,
      required: 18,
      due: "2027-03-31",
    });
  });
});

describe("study_progress grade", () => {
  it("names the parts a degree's Gesamtnote leaves out, with a note on what that means", async () => {
    const out = await progressOf((progress) => ({
      ...progress,
      grade: { ...progress.grade, current: 2.3, partsMissing: ["minor", "subject"] },
    }));
    expect(out.grade).toMatchObject({
      current: 2.3,
      parts_left_out: ["Nebenfach", "Zweites Fach"],
      note: NOTES.partsLeftOut,
    });
  });

  it("names each missing part once, however often a snapshot repeats it", async () => {
    const repeated = Array.from({ length: 1200 }, (_, i): PartRole => (i % 2 === 0 ? "education" : "minor"));
    const out = await progressOf((progress) => ({ ...progress, grade: { ...progress.grade, partsMissing: repeated } }));
    expect((out.grade as { parts_left_out: unknown }).parts_left_out).toEqual(["Bildungswissenschaften", "Nebenfach"]);
  });

  it("names the missing parts without the note where the grade shows no number they would change", async () => {
    const out = await progressOf((progress) => ({
      ...progress,
      grade: { ...progress.grade, current: null, outlook: "none", partsMissing: ["minor"] },
    }));
    expect(out.grade).toMatchObject({ parts_left_out: ["Nebenfach"] });
    expect(Object.keys(out.grade as object)).not.toContain("note");
    const outlook = await progressOf((progress) => ({
      ...progress,
      grade: { ...progress.grade, current: null, outlook: "safe", partsMissing: ["minor"] },
    }));
    expect(outlook.grade).toMatchObject({ note: NOTES.partsLeftOut });
  });

  it("says nothing more for a snapshot without missing parts, an older app's too", async () => {
    const out = await progressOf((progress) => ({ ...progress, grade: { ...progress.grade, current: 2.3 } }));
    expect(Object.keys(out.grade as object)).not.toContain("parts_left_out");
    expect(Object.keys(out.grade as object)).not.toContain("note");
  });
});
