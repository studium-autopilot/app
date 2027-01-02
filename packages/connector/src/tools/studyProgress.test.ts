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

  it("lists per-part orientation rules when a composed degree has several, without claiming no Orientierungsprüfung when a part has one", async () => {
    const mixed = await progressOf((progress) => ({
      ...progress,
      orientation: {
        met: false,
        ects: 6,
        required: 48,
        deadline: "2027-03-31",
        kind: "moduleDeadline",
        parts: [
          { name: "Soziologie", met: false, ects: 6, required: 18, deadline: "2027-03-31", kind: "moduleDeadline" },
          { name: "Politik", met: false, ects: 0, required: 30, deadline: "2028-03-31", kind: "orientationExam" },
        ],
      },
    }));
    expect(mixed.orientation).toEqual({
      status: "open",
      parts: [
        { name: "Soziologie", kind: "module_deadlines", status: "open", ects: 6, required: 18, due: "2027-03-31" },
        { name: "Politik", kind: "orientierungspruefung", status: "open", ects: 0, required: 30, due: "2028-03-31" },
      ],
      note: NOTES.mixedOrientation,
    });
    expect(mixed.orientation).not.toHaveProperty("due");
    expect((mixed.orientation as { note: string }).note).not.toMatch(/^Not an Orientierungsprüfung/);

    const allDeadlines = await progressOf((progress) => ({
      ...progress,
      orientation: {
        met: false,
        ects: 6,
        required: 30,
        deadline: "2027-03-31",
        kind: "moduleDeadline",
        parts: [
          { name: "Fach A", met: false, ects: 6, required: 18, deadline: "2027-03-31", kind: "moduleDeadline" },
          { name: "Fach B", met: false, ects: 0, required: 12, deadline: "2028-03-31", kind: "moduleDeadline" },
        ],
      },
    }));
    expect(allDeadlines.orientation).toMatchObject({
      kind: "module_deadlines",
      status: "open",
      note: NOTES.moduleDeadlines,
    });

    const allExams = await progressOf((progress) => ({
      ...progress,
      orientation: {
        met: false,
        ects: 18,
        required: 48,
        deadline: "2027-03-31",
        kind: "orientationExam",
        parts: [
          { name: "Fach A", met: true, ects: 18, required: 18, deadline: "2027-03-31", kind: "orientationExam" },
          { name: "Fach B", met: false, ects: 0, required: 30, deadline: "2028-03-31", kind: "orientationExam" },
        ],
      },
    }));
    expect(allExams.orientation).toMatchObject({ kind: "orientierungspruefung", status: "open" });
    expect(allExams.orientation).not.toHaveProperty("note");
  });

  it("includes the part name on composed milestones when present", async () => {
    const out = await progressOf((progress) => ({
      ...progress,
      milestones: [
        { kind: "moduleDeadlines", part: "Soziologie", date: "2027-03-31", done: false, past: false, estimated: false },
        { kind: "orientation", part: "Politik", date: "2028-03-31", done: false, past: false, estimated: false },
        { kind: "degree", date: "2029-09-30", done: false, past: false, estimated: false },
      ],
    }));
    expect(out.milestones).toEqual([
      { kind: "moduleDeadlines", part: "Soziologie", date: "2027-03-31", state: "open" },
      { kind: "orientation", part: "Politik", date: "2028-03-31", state: "open" },
      { kind: "degree", date: "2029-09-30", state: "open" },
    ]);
  });
});

describe("study_progress grade and ects", () => {
  it("names the parts a degree leaves out on both grade and ects, with notes on what that means", async () => {
    const out = await progressOf((progress) => ({
      ...progress,
      ects: { ...progress.ects, earned: 60, total: 120 },
      grade: { ...progress.grade, current: 2.3, partsMissing: ["minor", "subject"] },
    }));
    expect(out.grade).toMatchObject({
      current: 2.3,
      parts_left_out: ["Nebenfach", "Zweites Fach"],
      note: NOTES.partsLeftOut,
    });
    expect(out.ects).toMatchObject({
      done: 60,
      required: 120,
      parts_left_out: ["Nebenfach", "Zweites Fach"],
      note: NOTES.ectsPartsLeftOut,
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
    expect(Object.keys(out.ects as object)).not.toContain("parts_left_out");
    expect(Object.keys(out.ects as object)).not.toContain("note");
  });

  it("marks a grade whose ordinance leaves open how it is formed as estimated, and only that", async () => {
    const rowOf = async (grade: object) =>
      (await progressOf((progress) => ({ ...progress, grade: { ...progress.grade, ...grade } }))).grade;
    expect(await rowOf({ current: 2.3, unconfirmed: true })).toMatchObject({ current: 2.3, estimated: true });
    expect(Object.keys((await rowOf({ current: 2.3 })) as object)).not.toContain("estimated");
    expect(Object.keys((await rowOf({ current: null, unconfirmed: true })) as object)).not.toContain("estimated");
    const parts = [
      { name: "A", grade: 2, ects: 6, unconfirmed: true },
      { name: "B", grade: 2, ects: 6 },
    ];
    expect(await rowOf({ current: null, mixedScales: true, parts })).toMatchObject({
      parts: [{ name: "A", grade: 2, ects: 6, estimated: true }, { name: "B" }],
    });
  });
});
