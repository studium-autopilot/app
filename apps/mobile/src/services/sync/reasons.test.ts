import { afterEach, describe, expect, it } from "vitest";
import type { Clock } from "@studium-autopilot/core";
import type { Runtime } from "../runtime";
import * as study from "../studyActions";
import type { SyncReason } from "./backend";
import { memoryCloud } from "./memoryCloud";
import { runSync, setSync } from "./runSync";
import { closeRuntime, raceDevice } from "./testing/hookedRuntime";

const T0 = Date.UTC(2026, 10, 16, 13, 0);
const clock: Clock = { now: () => T0 };

const runtimes: Runtime[] = [];
afterEach(async () => {
  for (const rt of runtimes.splice(0)) await closeRuntime(rt);
});

async function device(): Promise<Runtime> {
  const { rt } = await raceDevice(11, clock);
  runtimes.push(rt);
  await setSync(rt, "relay", { on: true });
  await study.addTodo(rt, { text: "Heute notiert" });
  return rt;
}

describe("why a backend can't be used", () => {
  it("becomes the sync's problem, each reason its own", async () => {
    const reasons: SyncReason[] = ["offline", "removed", "no-key", "paused"];
    for (const reason of reasons) {
      const rt = await device();
      const outcome = await runSync(rt, memoryCloud().backend({ online: () => false, reason: () => reason }), null, "relay");
      expect({ reason, outcome, problem: rt.device.relay.problem }).toEqual({ reason, outcome: { kind: "unavailable" }, problem: reason });
    }
  });

  it("without a reason (iCloud: nobody signed in, iCloud Drive off) is `unavailable`, as before", async () => {
    const rt = await device();
    await runSync(rt, memoryCloud().backend({ online: () => false }));
    expect(rt.device.sync.problem).toBe("unavailable");
  });

  it("is a write refused for a pause, of every request or of uploads only, or for room: the changes wait, the sync isn't complete", async () => {
    for (const refused of ["paused", "writes-paused", "full"] as const) {
      const rt = await device();
      const cloud = memoryCloud("space-1", { sequenced: true, skipEchoWrites: true });
      await runSync(rt, cloud.backend({ refused: () => refused }), null, "relay");
      expect({ refused, problem: rt.device.relay.problem, lastSyncAt: rt.device.relay.lastSyncAt, files: cloud.files.size }).toEqual({
        refused, problem: refused, lastSyncAt: null, files: 0,
      });
      // Once the server takes them again, they go up.
      await runSync(rt, cloud.backend(), null, "relay");
      expect({ problem: rt.device.relay.problem, files: cloud.files.size }).toEqual({ problem: null, files: 1 });
    }
  });

  it("stays the problem of its own backend: iCloud's marks don't hear the relay's", async () => {
    const rt = await device();
    await runSync(rt, memoryCloud().backend());
    await runSync(rt, memoryCloud("space-1").backend({ online: () => false, reason: () => "removed" }), null, "relay");
    expect([rt.device.sync.problem, rt.device.relay.problem]).toEqual([null, "removed"]);
  });
});
