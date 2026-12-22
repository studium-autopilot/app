/**
 * `study_progress` gives a value in juristischen Punkten with its scale and a note on it, and a degree without a Gesamtnote its
 * parts' Fachnoten and a note on why; a snapshot without those fields (an older app's) reads as before (docs/connector.md ›
 * Snapshot). Invented snapshots in the contract's shape.
 */
import { parseAgentSnapshot, type AgentModule, type AgentProgress, type AgentSnapshot } from "@studium-autopilot/core";
import { describe, expect, it } from "vitest";
import { callTool, demoSnapshotAt, recordOf, testHandler } from "../testing";
import { NOTES } from "../notes";

const module = (code: string, more: Partial<AgentModule>): AgentModule => ({
  code,
  name: code,
  ects: 20,
  status: "passed",
  inPlan: true,
  ...more,
});

async function snapshotWith(modules: AgentModule[], grade: AgentProgress["grade"]): Promise<AgentSnapshot> {
  const demo = await demoSnapshotAt();
  return { ...demo, modules, progress: { ...demo.progress, grade } };
}

const MIXED: AgentProgress["grade"] = {
  current: null,
  groups: [
    { weight: 0.6, ects: 20, mean: 1.7 },
    { weight: 0.4, ects: 20, mean: null, points: 9 },
  ],
  outlook: "none",
  mixedScales: true,
  parts: [
    { name: "Hauptfach", grade: 1.7, ects: 20 },
    { name: "Jura", points: 9, ects: 20 },
  ],
};

async function progressOf(modules: AgentModule[], grade: AgentProgress["grade"], args: Record<string, unknown> = {}) {
  const snapshot = await snapshotWith(modules, grade);
  const { handle } = await testHandler({ load: { kind: "ok", record: recordOf(snapshot) } });
  const result = await callTool(handle, "study_progress", args);
  return JSON.parse(result.content[0]?.text ?? "{}") as Record<string, unknown>;
}

describe("study_progress in Punkten", () => {
  it("gives a catalog on Punkte alone its grades, Gesamtnote and Zielnote with the scale and a note on it", async () => {
    const body = await progressOf([module("J1", { points: 11.5 }), module("J2", { status: "registered" })], {
      current: null,
      groups: [{ weight: 1, ects: 20, mean: null, points: 11.5 }],
      outlook: "none",
      points: { current: 11.5, target: 10, outlook: "needs", needs: 8.5 },
    });
    expect(body.grade).toEqual({
      scale: "punkte",
      current: 11.5,
      target: 10,
      outlook: "needs",
      needs: 8.5,
      groups: [{ weight: 1, ects: 20, mean: 11.5, scale: "punkte" }],
    });
    expect((body.modules as unknown[])[0]).toMatchObject({ code: "J1", grade: 11.5, scale: "punkte" });
    expect(body.note).toBe(NOTES.punkte);
  });

  it("gives a degree without a Gesamtnote each Fachnote on its own scale without cross-scale weights and says why there is none", async () => {
    const body = await progressOf([module("H1", { grade: 1.7 }), module("J1", { points: 9 })], MIXED);
    // Even an older app's snapshot carrying KRPO weights on `groups` must not leak cross-scale weights alongside `parts`.
    expect(body.grade).toEqual({
      outlook: "none",
      parts: [
        { name: "Hauptfach", grade: 1.7, ects: 20 },
        { name: "Jura", grade: 9, scale: "punkte", ects: 20 },
      ],
    });
    expect(body.grade).not.toHaveProperty("groups");
    expect(body.note).toBe(`${NOTES.noOverall} ${NOTES.punkte}`);
  });

  it("notes the scale for a module asked for by name, and only there", async () => {
    const modules = [module("H1", { grade: 1.7 }), module("J1", { points: 9 })];
    const grade: AgentProgress["grade"] = { current: null, groups: [], outlook: "none" };
    expect(await progressOf(modules, grade, { module: "J1" })).toMatchObject({
      modules: [{ grade: 9, scale: "punkte" }],
      note: NOTES.punkte,
    });
    expect(await progressOf(modules, grade, { module: "H1" })).not.toHaveProperty("note");
  });

  it("reads an older app's snapshot, which withholds Punkte, as before: no scale, no note", async () => {
    const body = await progressOf([module("H1", { grade: 1.7 }), module("J1", {})], {
      current: null,
      groups: [
        { weight: 0.6, ects: 20, mean: 1.7 },
        { weight: 0.4, ects: 20, mean: null },
      ],
      outlook: "none",
    });
    expect(body.grade).toEqual({
      outlook: "none",
      groups: [
        { weight: 0.6, ects: 20, mean: 1.7 },
        { weight: 0.4, ects: 20 },
      ],
    });
    expect(body).not.toHaveProperty("note");
    expect(JSON.stringify(body)).not.toContain("punkte");
  });

  it("gives the value in Punkten wherever a snapshot holds one beside a German grade, so a scale never labels the wrong number", async () => {
    const onPoints = await progressOf([module("J1", { points: 9, grade: 1.7 })], {
      current: null,
      groups: [{ weight: 1, ects: 20, mean: 1.7, points: 9 }],
      outlook: "none",
      points: { current: 9, outlook: "none" },
    });
    expect((onPoints.modules as unknown[])[0]).toMatchObject({ grade: 9, scale: "punkte" });
    expect(onPoints.grade).toMatchObject({ groups: [{ mean: 9, scale: "punkte" }] });
    const mixed = await progressOf([module("J1", { points: 9, grade: 1.7 })], {
      ...MIXED,
      parts: [{ name: "Jura", grade: 1.7, points: 9, ects: 20 }],
    });
    expect(mixed.grade).toMatchObject({ parts: [{ name: "Jura", grade: 9, scale: "punkte" }] });
  });

  it("never emits cross-scale weights on mixedScales, even on parts or snapshots without parts", async () => {
    const withPartWeight = await progressOf([module("H1", { grade: 1.7 })], {
      ...MIXED,
      parts: [
        { name: "Hauptfach", grade: 1.7, weight: 0.6, ects: 20 },
        { name: "Jura", points: 9, weight: 0.4, ects: 20 },
      ],
    });
    expect(withPartWeight.grade).not.toHaveProperty("groups");
    for (const part of (withPartWeight.grade as { parts: object[] }).parts) expect(part).not.toHaveProperty("weight");
    const withoutParts = await progressOf([module("H1", { grade: 1.7 }), module("J1", { points: 9 })], {
      current: null,
      groups: [
        { weight: 0.6, ects: 20, mean: 1.7 },
        { weight: 0.4, ects: 20, mean: null, points: 9 },
      ],
      outlook: "none",
      mixedScales: true,
    });
    for (const group of (withoutParts.grade as { groups: object[] }).groups) expect(group).not.toHaveProperty("weight");
  });

  it("exposes grade.parts with weights for German-scale composed degrees", async () => {
    const body = await progressOf([module("H1", { grade: 1.7 }), module("N1", { grade: 2.3 })], {
      current: 1.9,
      groups: [
        { weight: 0.62, ects: 20, mean: 1.7 },
        { weight: 0.38, ects: 20, mean: 2.3 },
      ],
      outlook: "none",
      parts: [
        { name: "Soziologie", grade: 1.7, weight: 0.62, ects: 20 },
        { name: "Politik", grade: 2.3, weight: 0.38, ects: 20 },
      ],
    });
    expect(body.grade).toMatchObject({
      current: 1.9,
      parts: [
        { name: "Soziologie", grade: 1.7, weight: 0.62, ects: 20 },
        { name: "Politik", grade: 2.3, weight: 0.38, ects: 20 },
      ],
    });
    expect(body).not.toHaveProperty("note");
  });

  it("drops a Zielnote off the German scale from an app before Punkte, with the outlook computed on it", async () => {
    // A Zielnote of 12 Punkte, synced to a device whose app sends it as a German one with "safe".
    const old = await progressOf([module("H1", { grade: 1.7 })], {
      current: 1.7,
      groups: [{ weight: 1, ects: 20, mean: 1.7 }],
      target: 12,
      outlook: "safe",
    });
    expect(old.grade).toEqual({ current: 1.7, outlook: "none", groups: [{ weight: 1, ects: 20, mean: 1.7 }] });
    const german = await progressOf([module("H1", { grade: 1.7 })], {
      current: 1.7,
      groups: [{ weight: 1, ects: 20, mean: 1.7 }],
      target: 2,
      outlook: "needs",
      needs: 2.1,
    });
    expect(german.grade).toMatchObject({ target: 2, outlook: "needs", needs: 2.1 });
  });

  it("passes the server's parser, which refuses a malformed points field", async () => {
    const json = JSON.parse(JSON.stringify(await snapshotWith([module("J1", { points: 9 })], MIXED))) as AgentSnapshot;
    expect(parseAgentSnapshot(json)).toEqual({ kind: "ok", snapshot: json });
    const parts = [{ name: "Jura", points: "9", ects: 20 }];
    const broken = { ...json, progress: { ...json.progress, grade: { ...json.progress.grade, parts } } };
    expect(parseAgentSnapshot(broken)).toMatchObject({ kind: "invalid", path: "progress.grade.parts.0.points" });
    expect(parseAgentSnapshot({ ...json, modules: [{ ...json.modules[0], points: null }] })).toMatchObject({
      kind: "invalid",
      path: "modules.0.points",
    });
  });
});
