/**
 * The plan's test snapshots are ones the app could upload: the reader takes them (`parseAgentSnapshot`), so no tool test or bench
 * runs on a shape the server would refuse as `unreadable`.
 */
import { describe, expect, it } from "vitest";
import { AGENT_PLAN_MODULE_ROWS, AGENT_PLAN_ROWS, parseAgentSnapshot, type AgentSnapshot } from "@studium-autopilot/core";
import { demoSnapshotAt, withAppParts } from "../testing";
import { plannedModules, statsDeck, withPlanRows, worstPlanModule, worstRowsModule } from "./testing";

const read = (snapshot: AgentSnapshot) => parseAgentSnapshot(JSON.parse(JSON.stringify(snapshot))).kind;
const rowsOf = (modules: ReturnType<typeof plannedModules>) =>
  modules.reduce((sum, module) => sum + (module.chapterList ?? []).reduce((n, chapter) => n + 1 + (chapter.parts?.length ?? 0), 0), 0);

describe("the plan's test snapshots", () => {
  it("are read: invented rows beside the app parts, and a module at the caps beside them", async () => {
    const rows = withPlanRows(await demoSnapshotAt());
    expect(read(rows)).toBe("ok");
    expect(read({ ...rows, plan: { ...rows.plan!, modules: [...rows.plan!.modules, worstPlanModule("E101")] } })).toBe("ok");
    const parts = withAppParts(await demoSnapshotAt());
    const decks = Array.from({ length: 150 }, (_, i) => statsDeck(i, "E101"));
    expect(read({ ...parts, plan: { ...parts.plan!, modules: [worstPlanModule("E101")], settings: { share: 60, used: 60 } }, cards: { ...parts.cards!, decks } })).toBe("ok");
  });

  it(`build modules at the caps under a budget as the app does: ${AGENT_PLAN_ROWS} rows in all, distinct ids per module`, async () => {
    const lists = ["E101", "S100", "B180", "B110", "B120"].map(worstRowsModule);
    const modules = plannedModules(lists);
    expect(rowsOf(modules)).toBe(AGENT_PLAN_ROWS);
    expect(rowsOf(plannedModules(lists, AGENT_PLAN_MODULE_ROWS))).toBe(AGENT_PLAN_MODULE_ROWS);
    expect(modules[0]?.chapterList?.[0]?.id).not.toBe(modules[1]?.chapterList?.[0]?.id);
    const parts = withAppParts(await demoSnapshotAt());
    expect(read({ ...parts, plan: { ...parts.plan!, modules, settings: { share: null, used: 70 } } })).toBe("ok");
  });
});
