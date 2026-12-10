import { afterEach, describe, expect, it } from "vitest";
import { chapterKey, DEFAULT_PLAN_SETTINGS, normalizePlanSettings, type Clock } from "@studium-autopilot/core";
import { loadDeviceValue, NO_CONNECTOR, saveDeviceValue } from "../data/deviceRepo";
import { syncedTx } from "../data/testing/syncedTx";
import { byStudent, loadUserState, putTick, putUserSetting, storedPlanSettings, storedTicks } from "../data/userRepo";
import { putRow } from "../data/userRows";
import { applyPlanChange, undoAssistantChanges, type ReceivedChange } from "./assistantChanges";
import { saveOwnList } from "./planActions";
import type { Runtime } from "./runtime";
import { closeRuntime, raceDevice } from "./sync/testing/hookedRuntime";

const SENT = Date.UTC(2026, 10, 16, 13, 0);
const MIN = 60_000;
const SEMESTER = "WS 2026/27";
const clock: Clock = { now: () => SENT + MIN };

const runtimes: Runtime[] = [];
afterEach(async () => {
  for (const rt of runtimes.splice(0)) await closeRuntime(rt);
});

async function device(): Promise<Runtime> {
  const { rt } = await raceDevice(11, clock);
  runtimes.push(rt);
  return rt;
}

const received = (change: ReceivedChange["change"]): ReceivedChange => ({ id: "plan0000000000000000000", sent: SENT, from: { client: "claude.ai", kind: "web" }, change, late: false });

describe("an assistant's Lernplan change", () => {
  it("ticks a chapter of the student's own list, for a module without a central one", async () => {
    const rt = await device();
    await saveOwnList(rt, { moduleCode: "S100", semester: SEMESTER, text: "1 Einführung\n2 Märkte", source: "" });
    const id = rt.user.ownLists[0]!.chapters[1]!.id;
    expect(await applyPlanChange(rt, received({ v: 1, module: "S100", semester: SEMESTER, understood: [id] }), (held) => held)).toBe(true);
    const key = chapterKey("S100", SEMESTER, id);
    expect((await storedTicks(rt.db)).filter((tick) => tick.done).map((tick) => tick.key)).toEqual([key]);
  });

  it("marks the change done on the connector's value as stored, keeping what another write stored meanwhile", async () => {
    const rt = await device();
    await saveOwnList(rt, { moduleCode: "S100", semester: SEMESTER, text: "1 Einführung\n2 Märkte", source: "" });
    const id = rt.user.ownLists[0]!.chapters[1]!.id;
    // A listing heard while the change queued: stored, while the copy the caller held still lacks it.
    await saveDeviceValue(rt.db, "connector", { ...rt.device.connector, contactAt: 42 });
    await applyPlanChange(rt, received({ v: 1, module: "S100", semester: SEMESTER, understood: [id] }), (held) => ({ ...held, planDone: [...held.planDone, "plan0"] }));
    expect(await loadDeviceValue(rt.db, "connector", NO_CONNECTOR)).toMatchObject({ contactAt: 42, planDone: ["plan0"] });
  });

  it("leaves a chapter unticked on another device before the change was sent as it is, on a clock far behind, also on screen", async () => {
    // This iPhone's clock runs an hour behind: the change counts from its own stamp, capped near that clock, which is before
    // the untick the student made on the iPad five minutes before the change was sent.
    const { rt } = await raceDevice(11, { now: () => SENT - 60 * MIN });
    runtimes.push(rt);
    await saveOwnList(rt, { moduleCode: "S100", semester: SEMESTER, text: "1 Einführung\n2 Märkte", source: "" });
    const id = rt.user.ownLists[0]!.chapters[1]!.id;
    const key = chapterKey("S100", SEMESTER, id);
    const untick = { at: SENT - 5 * MIN, by: "dPad" };
    await rt.db.transaction((tx) => putTick(syncedTx(tx), { key, moduleCode: "S100", done: false }, untick, byStudent(untick)));
    rt.user = await loadUserState(rt.db);
    await applyPlanChange(rt, received({ v: 1, module: "S100", semester: SEMESTER, understood: [id] }), (held) => held);
    const ticked = (ticks: readonly { key: string; done: boolean }[]) => ticks.some((tick) => tick.key === key && tick.done);
    expect([ticked(await storedTicks(rt.db)), ticked(rt.user.ticks)]).toEqual([false, false]);
  });

  it("on a clock far behind, says nothing it didn't write: no change, no line, the share as held also on screen, nothing to undo", async () => {
    const { rt } = await raceDevice(11, { now: () => SENT - 60 * MIN });
    runtimes.push(rt);
    await saveOwnList(rt, { moduleCode: "S100", semester: SEMESTER, text: "1 Einführung\n2 Märkte", source: "" });
    const id = rt.user.ownLists[0]!.chapters[1]!.id;
    const key = chapterKey("S100", SEMESTER, id);
    // The student, on the iPad five minutes before the change was sent: the chapter unticked, the share at 80 %.
    const ipad = { at: SENT - 5 * MIN, by: "dPad" };
    await rt.db.transaction(async (tx) => {
      await putTick(syncedTx(tx), { key, moduleCode: "S100", done: false }, ipad, byStudent(ipad));
      await putUserSetting(syncedTx(tx), "studyPlan", normalizePlanSettings({ ...DEFAULT_PLAN_SETTINGS, sharePercent: 80 }), ipad, byStudent(ipad));
    });
    rt.user = await loadUserState(rt.db);
    const changed = await applyPlanChange(rt, received({ v: 1, module: "S100", semester: SEMESTER, understood: [id], share: 60 }), (held) => held);
    const shares = [rt.user.planSettings?.sharePercent, (await storedPlanSettings(rt.db)).settings?.sharePercent];
    expect([changed, rt.device.assistantChanges, shares]).toEqual([false, [], [80, 80]]);
    expect(await undoAssistantChanges(rt)).toEqual({ undone: 0, kept: 0, shareKept: false });
  });

  it("keeps the study minutes of the one number stored before 09.11.2026 when it changes the share", async () => {
    const rt = await device();
    await rt.db.transaction((tx) => putRow(syncedTx(tx), "setting", "dailyMinutes", 45, { at: SENT - MIN, by: rt.device.deviceId }));
    await applyPlanChange(rt, received({ v: 1, share: 70 }), (held) => held);
    expect((await storedPlanSettings(rt.db)).settings).toMatchObject({ sharePercent: 70, minutes: [45, 45, 45, 45, 45, 45, 45] });
  });
});
