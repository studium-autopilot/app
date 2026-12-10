/**
 * `update_study_plan` through the MCP handler, over a plan inbox in memory: what it queues is exactly what the app will read, with
 * module and semester from the snapshot; whatever it can't check against the snapshot's chapter rows stores nothing.
 */
import { beforeEach, describe, expect, it } from "vitest";
import { AGENT_PLAN_MODULE_ROWS, agentChapterRows, draftChapters, normalizeOwnList, ownChapterList, parseChapterText, type AgentSnapshot } from "@studium-autopilot/core";
import { callTool, demoSnapshotAt, errorOf, fixedClock, nodePlatform, recordOf, TEST_KEY, TEST_LINK, testHandler, withAppParts } from "../testing";
import { openPlanChange } from "./changeBlob";
import { memoryPlanInbox, plannedModules, testPlanWriter, withPlanRows, worstRowsModule } from "./testing";

let inbox: ReturnType<typeof memoryPlanInbox>;
let call: (args: Record<string, unknown>) => ReturnType<typeof callTool>;
let handle: Awaited<ReturnType<typeof testHandler>>["handle"];

async function handlerOn(snapshot: AgentSnapshot) {
  inbox = memoryPlanInbox();
  const plan = testPlanWriter(fixedClock(), inbox.store);
  ({ handle } = await testHandler({ load: { kind: "ok", record: recordOf(snapshot) }, plan }));
  call = (args) => callTool(handle, "update_study_plan", args);
}

/** What the inbox holds, opened with K as the app opens it. */
async function stored() {
  return Promise.all(inbox.entries.map(async (entry) => openPlanChange(nodePlatform(), TEST_KEY, TEST_LINK, entry.id, entry.sealed)));
}

beforeEach(async () => handlerOn(withPlanRows(await demoSnapshotAt())));

describe("update_study_plan", () => {
  it("queues ticks with exact ids, module and semester from the snapshot, and says what was already so", async () => {
    const result = await call({ module: "s 100", understood: "3.2, 1", not_understood: ["3/3.1"], share: 60 });
    expect(result.isError, result.content[0]?.text).toBeUndefined();
    expect(result.structuredContent).toMatchObject({
      status: "queued",
      module: "S100",
      understood: ["3/3.2", "1"],
      not_understood: ["3/3.1"],
      share: "60",
      already: { understood: 1, not_understood: 0, share: false },
      waiting: 1,
      expires: expect.stringMatching(/^2026-11-23T14:02/),
    });
    expect(await stored()).toEqual([
      { kind: "ok", change: { v: 1, module: "S100", semester: "WS 2026/27", understood: ["3/3.2", "1"], notUnderstood: ["3/3.1"], share: 60 }, json: expect.any(String) },
    ]);
  });

  it("answers unchanged and writes nothing for the same change again", async () => {
    await call({ module: "B180", understood: "2" });
    const again = await call({ module: "B180", understood: "m4q8" });
    expect(again.structuredContent).toMatchObject({ status: "unchanged", waiting: 1 });
    expect([inbox.entries.length, inbox.calls.put]).toEqual([1, 1]);
  });

  it("takes the share alone, 60, 70 or 80 as the app's sheet offers them, and says when it already is the student's choice", async () => {
    const seventy = await call({ share: 70 });
    expect(seventy.structuredContent).toMatchObject({ status: "queued", share: "70", already: { understood: 0, not_understood: 0, share: false } });
    expect(seventy.structuredContent?.module).toBeUndefined();
    expect((await stored())[0]).toMatchObject({ change: { v: 1, share: 70 } });
    const rows = withPlanRows(await demoSnapshotAt());
    await handlerOn({ ...rows, plan: { ...rows.plan!, settings: { share: 80, used: 80 } } });
    expect((await call({ share: "80" })).structuredContent).toMatchObject({ status: "queued", already: { share: true } });
  });

  it("never sets the share from the target grade: that stays the student's choice in the app", async () => {
    for (const share of ["grade", "Grade", 0, 65, 100]) {
      const error = errorOf(await call({ share }));
      expect([error.code, error.message.includes("not one of the choices")], `${share}: ${error.message}`).toEqual(["invalid_argument", true]);
    }
    expect(inbox.calls.put).toBe(0);
  });

  it("stores nothing for an id that isn't one of the module's chapters, and names the rows it may have meant", async () => {
    const result = await call({ module: "B180", understood: "1, Testkapitel" });
    const error = errorOf(result);
    expect(error.code).toBe("unknown_chapter");
    expect(error.message).toContain('"Testkapitel"');
    expect(error.hint).toContain("k7f3 (Testkapitel I)");
    expect([inbox.entries.length, inbox.calls.put, inbox.calls.state]).toEqual([0, 0, 0]);
  });

  it("refuses an unknown sub-chapter, and one the upload may leave out, storing nothing", async () => {
    expect(errorOf(await call({ module: "S100", understood: "4/4.1" }))).toMatchObject({
      code: "unknown_chapter",
      message: `Not in S100's chapter list: "4/4.1". Nothing was changed.`,
    });
    const leftOut = errorOf(await call({ module: "S100", understood: "8/8.1" }));
    expect([leftOut.code, leftOut.message]).toEqual(["unknown_chapter", 'Perhaps sub-chapters the upload leaves out: "8/8.1". Nothing was changed.']);
    expect(leftOut.hint).toContain("8 (Testkapitel 8)");
    expect(inbox.calls.put).toBe(0);
  });

  it("names the rows a number several rows show, apart from the ids no row has, for an own list as the app builds it", async () => {
    // Sub-chapters numbered 1, 2 as the student typed them: "2" is chapter 2 as much as a sub-chapter of 1, and six rows show "1".
    const lines = ["1 Einleitung", "  1 Motivation", "  2 Überblick", "2 Märkte", "  1 Angebot", "3 Steuern", "  1 Grundlagen", "4 Handel", "  1 Zölle", "5 Geld", "  1 Banken"];
    let n = 0;
    const chapters = draftChapters([], parseChapterText(lines.join("\n")),() => `k${n++}`);
    const own = normalizeOwnList({ moduleCode: "B180", semester: "WS 2026/27", source: "", since: null, active: true, kept: false, chapters });
    const [built] = agentChapterRows([ownChapterList(own!)], new Set());
    const rows = withPlanRows(await demoSnapshotAt());
    const plan = rows.plan!;
    await handlerOn({ ...rows, plan: { ...plan, modules: plan.modules.map((module) => (module.code === "B180" ? { ...module, ...built } : module)) } });
    const error = errorOf(await call({ module: "B180", understood: "1, 9, 3.1", not_understood: "2, Grundl" }));
    expect([error.code, error.message]).toEqual([
      "unknown_chapter",
      `Not in B180's chapter list: "9", "3.1", "Grundl". "1" fits several rows: k0, k0/k1, k3/k4, k5/k6, k7/k8 and 1 more; use one of their ` +
        `ids. "2" fits several rows: k0/k2, k3; use one of their ids. Nothing was changed.`,
    ]);
    expect(error.hint).toBe("Did you mean k5/k6 (Grundlagen)? Take ids from study_plan with module=B180, then call again.");
    const many = errorOf(await call({ module: "B180", understood: Array.from({ length: 8 }, (_, i) => `x${i}`).join(",") }));
    expect(many.message).toBe(`Not in B180's chapter list: "x0", "x1", "x2", "x3", "x4". 3 more ids fit no one row. Nothing was changed.`);
    expect(inbox.calls.put).toBe(0);
  });

  it("asks for exactly one planned module with chapter rows when ids are named", async () => {
    const cases: [Record<string, unknown>, string, string][] = [
      [{ understood: "1" }, "invalid_argument", "module is required"],
      [{ module: "S100", share: "70" }, "invalid_argument", "module goes only with"],
      [{ module: "S100, B180", understood: "1" }, "invalid_argument", "One module per call"],
      [{ module: "XY999", understood: "1" }, "unknown_module", "No module"],
      [{ module: "B110", understood: "1" }, "not_available", "has no Lernplan"],
      [{}, "invalid_argument", "Nothing to change"],
      [{ module: "S100", understood: "1", not_understood: "1" }, "invalid_argument", "in both"],
      [{ module: "S100", understood: "3.2", not_understood: "3/3.2" }, "invalid_argument", "in both"],
      [{ module: "S100", understood: "1 ; 2" }, "invalid_argument", "is not a chapter id"],
      [{ module: "S100", understood: Array.from({ length: 201 }, (_, i) => `x${i}`).join(",") }, "invalid_argument", "at most 200"],
      [{ share: "75" }, "invalid_argument", "not one of the choices"],
    ];
    for (const [args, code, part] of cases) {
      const error = errorOf(await call(args));
      expect([error.code, error.message.includes(part)], `${JSON.stringify(args).slice(0, 60)}: ${error.message}`).toEqual([code, true]);
    }
    expect(inbox.calls.put).toBe(0);
  });

  it("says the app hasn't uploaded a module's chapters when an app before them sent none", async () => {
    const parts = withAppParts(await demoSnapshotAt());
    await handlerOn(parts);
    expect(errorOf(await call({ module: "S100", understood: "1" }))).toMatchObject({ code: "not_available", message: "The app hasn't uploaded S100's chapters." });
    expect(inbox.calls.put).toBe(0);
  });

  it("says a module the upload's row budget left out is ticked in the app, since the next upload leaves it out too", async () => {
    const parts = withAppParts(await demoSnapshotAt());
    const modules = plannedModules(["E101", "S100"].map(worstRowsModule), AGENT_PLAN_MODULE_ROWS);
    expect(modules.map((module) => module.chaptersLeftOut)).toEqual([undefined, true]);
    await handlerOn({ ...parts, plan: { ...parts.plan!, modules, settings: { share: 70, used: 70 } } });
    expect(errorOf(await call({ module: "S100", understood: "1" }))).toEqual({
      code: "not_available",
      message: "S100's chapters didn't fit in the app's upload, so they can't be ticked here; the next upload leaves them out too.",
      hint: `Nothing was changed. The student ticks them in Studium Autopilot (Lernen). The share ("Alles verstanden nach") still works here, without module.`,
    });
    expect(inbox.calls.put).toBe(0);
    const read = (await callTool(handle, "study_plan", { module: "E101, S100" })).structuredContent as { modules: { code: string; chapters_left_out?: boolean }[]; next?: string };
    expect(read.modules.map((module) => [module.code, module.chapters_left_out])).toEqual([["E101", undefined], ["S100", true]]);
    expect(read.next).toBe(
      `S100: chapters_left_out, the chapters didn't fit in the app's upload, so update_study_plan can't tick them; the student ticks ` +
        `them in Studium Autopilot (Lernen). The share ("Alles verstanden nach") still works.`,
    );
    expect((await call({ share: 80 })).structuredContent?.status).toBe("queued");
  });

  it("answers changes_waiting once five changes wait, and stores nothing more", async () => {
    for (const id of ["1", "2", "4", "5", "6"]) expect((await call({ module: "S100", understood: id })).structuredContent?.status).toBe("queued");
    const full = errorOf(await call({ module: "S100", understood: "7" }));
    expect([full.code, full.message]).toEqual(["changes_waiting", "5 changes from assistants already wait for the student's app, as much as can wait."]);
    expect(inbox.entries).toHaveLength(5);
  });
});
