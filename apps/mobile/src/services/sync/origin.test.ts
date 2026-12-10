import { afterEach, describe, expect, it } from "vitest";
import type { Clock } from "@studium-autopilot/core";
import { storedPlanSettings } from "../../data/userRepo";
import { applyPlanChange } from "../assistantChanges";
import { setPlanSettings } from "../planActions";
import type { Runtime } from "../runtime";
import { memoryCloud } from "./memoryCloud";
import { runSync } from "./runSync";
import { closeRuntime, raceDevice } from "./testing/hookedRuntime";

/** When the assistant's change was sent, by the server's clock. */
const SENT = Date.UTC(2026, 10, 16, 13, 0);
const MIN = 60_000;

const runtimes: Runtime[] = [];
afterEach(async () => {
  for (const rt of runtimes.splice(0)) await closeRuntime(rt);
});

async function device(seed: number, clock: Clock): Promise<Runtime> {
  const { rt } = await raceDevice(seed, clock);
  runtimes.push(rt);
  return rt;
}

/** An assistant's change of „Alles verstanden nach“, applied on `rt` now. */
const applyShare = (rt: Runtime, share: 60 | 70 | 80) =>
  applyPlanChange(rt, { id: `plan${share}000000000000000000`, sent: SENT, from: { client: "claude.ai", kind: "web" }, change: { v: 1, share }, late: false }, rt.device.connector);

const shareOn = async (rt: Runtime) => {
  const { settings, written } = await storedPlanSettings(rt.db);
  return { share: settings?.sharePercent ?? null, origin: written?.origin ?? null, at: written?.at ?? null };
};

describe("an assistant's Lernplan change between devices", () => {
  it("arrives on the other device as the assistant's, counting from when it was sent", async () => {
    const now = SENT + MIN;
    const cloud = memoryCloud();
    const phone = await device(11, { now: () => now });
    const ipad = await device(29, { now: () => now });
    await applyShare(phone, 70);
    await runSync(phone, cloud.backend());
    await runSync(ipad, cloud.backend());
    expect(await shareOn(ipad)).toEqual({ share: 70, origin: "assistant", at: SENT });
  });

  it("gives way to the student's edit made on another device after it was sent, though applied later", async () => {
    let now = SENT;
    const clock: Clock = { now: () => now };
    const cloud = memoryCloud();
    const phone = await device(11, clock);
    const ipad = await device(29, clock);
    // 5 minutes after the change was sent the student chose 80 % on the iPad; the phone applied the change 5 minutes later.
    now = SENT + 5 * MIN;
    await setPlanSettings(ipad, { sharePercent: 80 });
    now = SENT + 10 * MIN;
    await applyShare(phone, 70);
    for (const rt of [phone, ipad, phone]) await runSync(rt, cloud.backend());
    expect([await shareOn(phone), await shareOn(ipad)]).toEqual([
      { share: 80, origin: "student", at: SENT + 5 * MIN },
      { share: 80, origin: "student", at: SENT + 5 * MIN },
    ]);
  });

  it("wins over the student's edit made on another device before it was sent, also applied on a clock behind the server's", async () => {
    let now = SENT;
    const cloud = memoryCloud();
    // The phone's clock runs 5 minutes behind; it applies the change before it merged the iPad's edit.
    const phone = await device(11, { now: () => now - 5 * MIN });
    const ipad = await device(29, { now: () => now });
    now = SENT - 2 * MIN;
    await setPlanSettings(ipad, { sharePercent: 80 });
    await runSync(ipad, cloud.backend());
    now = SENT + MIN;
    await applyShare(phone, 70);
    for (const rt of [phone, ipad, phone]) await runSync(rt, cloud.backend());
    expect([await shareOn(phone), await shareOn(ipad)]).toEqual([
      { share: 70, origin: "assistant", at: SENT },
      { share: 70, origin: "assistant", at: SENT },
    ]);
  });

  it("gives way to the student's later edit on the device that applied it, also when its clock is behind the server's", async () => {
    let now = SENT + MIN;
    const cloud = memoryCloud();
    // The phone's clock runs 5 minutes behind: it applies the change at what it takes for 4 minutes before it was sent.
    const phone = await device(11, { now: () => now - 5 * MIN });
    const ipad = await device(29, { now: () => now });
    await applyShare(phone, 70);
    await runSync(phone, cloud.backend());
    await runSync(ipad, cloud.backend());
    now += MIN;
    await setPlanSettings(phone, { sharePercent: 80 });
    for (const rt of [phone, ipad, phone]) await runSync(rt, cloud.backend());
    expect([(await shareOn(phone)).share, (await shareOn(ipad)).share]).toEqual([80, 80]);
  });

  it("gives way to the student's later edit also on a clock further behind the server's than the skew cap", async () => {
    let now = SENT + MIN;
    const cloud = memoryCloud();
    // 15 minutes behind: the clock takes the change's time in only 10 minutes ahead of its own.
    const phone = await device(11, { now: () => now - 15 * MIN });
    const ipad = await device(29, { now: () => now });
    await applyShare(phone, 70);
    // Its own state file now holds the change: a later sync reads it back before it writes the file again.
    await runSync(phone, cloud.backend());
    now += MIN;
    await setPlanSettings(phone, { sharePercent: 80 });
    for (const rt of [phone, ipad, phone]) await runSync(rt, cloud.backend());
    expect([(await shareOn(phone)).share, (await shareOn(ipad)).share]).toEqual([80, 80]);
  });
});
