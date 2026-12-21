/** Core `update_study_plan` tool correctness: queueing, dedup, share, validation, and waiting cap. */
import { beforeEach, describe, expect, it } from "vitest";
import { AGENT_PLAN_MODULE_ROWS, type AgentSnapshot } from "@studium-autopilot/core";
import {
  callTool,
  demoSnapshotAt,
  errorOf,
  fixedClock,
  nodePlatform,
  recordOf,
  TEST_KEY,
  TEST_LINK,
  testHandler,
  withAppParts,
} from "../testing";
import { openPlanChange } from "./changeBlob";
import { memoryPlanInbox, plannedModules, testPlanWriter, withPlanRows, worstRowsModule } from "./testing";

let inbox: ReturnType<typeof memoryPlanInbox>;
let call: (args: Record<string, unknown>) => ReturnType<typeof callTool>;

async function handlerOn(snapshot: AgentSnapshot) {
  inbox = memoryPlanInbox();
  const plan = testPlanWriter(fixedClock(), inbox.store);
  const { handle } = await testHandler({ load: { kind: "ok", record: recordOf(snapshot) }, plan });
  call = (args) => callTool(handle, "update_study_plan", args);
}

beforeEach(async () => handlerOn(withPlanRows(await demoSnapshotAt())));

describe("update_study_plan", () => {
  it("queues sealed ticks/share, answers resend unchanged, and accepts standalone share", async () => {
    const res = await call({ module: "s 100", understood: "3.2, 1", not_understood: ["3/3.1"], share: 60 });
    expect(res.isError, res.content[0]?.text).toBeUndefined();
    expect(res.structuredContent).toMatchObject({
      status: "queued",
      module: "S100",
      understood: ["3/3.2", "1"],
      not_understood: ["3/3.1"],
      share: "60",
      waiting: 1,
    });
    const entry = inbox.entries[0]!;
    expect(await openPlanChange(nodePlatform(), TEST_KEY, TEST_LINK, entry.id, entry.sealed)).toMatchObject({
      kind: "ok",
      change: {
        v: 1,
        module: "S100",
        semester: "WS 2026/27",
        understood: ["3/3.2", "1"],
        notUnderstood: ["3/3.1"],
        share: 60,
      },
    });

    await call({ module: "B180", understood: "2" });
    expect((await call({ module: "B180", understood: "m4q8" })).structuredContent).toMatchObject({
      status: "unchanged",
      waiting: 2,
    });
    expect((await call({ share: 70 })).structuredContent).toMatchObject({ status: "queued", share: "70" });
  });

  it("refuses invalid arguments, unknown/left-out chapters, and non-choice shares without storing", async () => {
    for (const [args, code] of [
      [{ understood: "1" }, "invalid_argument"],
      [{ module: "S100", share: "70" }, "invalid_argument"],
      [{ module: "XY999", understood: "1" }, "unknown_module"],
      [{ module: "B110", understood: "1" }, "not_available"],
      [{ module: "S100", understood: "1", not_understood: "1" }, "invalid_argument"],
      [{ share: "grade" }, "invalid_argument"],
      [{ module: "B180", understood: "1, Testkapitel" }, "unknown_chapter"],
      [{ module: "S100", understood: "8/8.1" }, "unknown_chapter"],
    ] as const) {
      expect(errorOf(await call(args)).code).toBe(code);
    }
    expect(inbox.calls.put).toBe(0);

    const parts = withAppParts(await demoSnapshotAt());
    const modules = plannedModules(["E101", "S100"].map(worstRowsModule), AGENT_PLAN_MODULE_ROWS);
    await handlerOn({ ...parts, plan: { ...parts.plan!, modules, settings: { share: 70, used: 70 } } });
    expect(errorOf(await call({ module: "S100", understood: "1" })).code).toBe("not_available");
  });

  it("stops at five waiting changes", async () => {
    for (const id of ["1", "2", "4", "5", "6"])
      expect((await call({ module: "S100", understood: id })).structuredContent?.status).toBe("queued");
    expect(errorOf(await call({ module: "S100", understood: "7" })).code).toBe("changes_waiting");
    expect(inbox.entries).toHaveLength(5);
  });
});
