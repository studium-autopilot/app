/**
 * A numbered listing that wasn't complete isn't kept: every later `unchanged` answer would reuse a listing that leaves a file out,
 * and where no device writes anything more (the relay skips echo writes) the number never moves, so that file would never be read.
 */
import { afterEach, describe, expect, it } from "vitest";
import type { Clock } from "@studium-autopilot/core";
import type { Runtime } from "../runtime";
import * as study from "../studyActions";
import { memoryCloud } from "./memoryCloud";
import { runSync } from "./runSync";
import { closeRuntime, raceDevice } from "./testing/hookedRuntime";
import { recording } from "./testing/recording";

const T0 = Date.UTC(2026, 10, 16, 13, 0);
let now = T0;
const clock: Clock = { now: () => now };
const runtimes: Runtime[] = [];
afterEach(async () => {
  for (const rt of runtimes.splice(0)) await closeRuntime(rt);
});
async function device(seed: number): Promise<Runtime> {
  const { rt } = await raceDevice(seed, clock);
  runtimes.push(rt);
  return rt;
}
const todos = (rt: Runtime) => rt.user.todos.map((todo) => todo.text).sort();

describe("a numbered listing that wasn't complete", () => {
  it.each([
    { name: "the relay (numbered listings, echo writes skipped)", options: { sequenced: true, skipEchoWrites: true } },
    { name: "numbered listings, echo writes not skipped", options: { sequenced: true, skipEchoWrites: false } },
    { name: "no numbers (as iCloud)", options: { sequenced: false, skipEchoWrites: false } },
  ])("isn't kept: the file it left out is read at the next sync, through $name", async ({ options }) => {
    now = T0;
    const cloud = memoryCloud("space-1", options);
    const phone = await device(11);
    const pad = await device(23);
    await study.addTodo(phone, { text: "Telefon" });
    await study.addTodo(pad, { text: "iPad" });
    for (const rt of [phone, pad, phone, pad]) await runSync(rt, cloud.backend());
    await study.addTodo(pad, { text: "iPad 2" });
    await runSync(pad, cloud.backend());
    // The phone's listing leaves the iPad's files out and says so (complete: false), with the number as it stands.
    const padId = pad.device.deviceId;
    await runSync(phone, cloud.backend({ unlisted: (file) => file.device === padId }));
    expect(todos(phone)).toEqual(["Telefon", "iPad"]);
    // From now on both sync with full listings; neither changes anything of its own.
    now += 60_000;
    const phoneSide = recording(cloud.backend());
    for (let round = 0; round < 3; round++) {
      await runSync(phone, phoneSide);
      await runSync(pad, cloud.backend());
    }
    expect(todos(phone)).toEqual(["Telefon", "iPad", "iPad 2"]);
    expect(phone.device.sync.lastSyncAt).toBe(now);
  });
});
