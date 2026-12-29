/** The scheduler alone, over a backend whose live line and answers the test decides (the whole path: `appStore.live.test.ts`). */
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { addTodo } from "../services/studyActions";
import type { LiveState, SyncBackend } from "../services/sync/backend";
import { memoryCloud } from "../services/sync/memoryCloud";
import { setSync } from "../services/sync/runSync";
import { closeRuntime, raceDevice } from "../services/sync/testing/hookedRuntime";
import { syncLock } from "./syncLock";
import { RELAY_TIMING, UPLOADS_KEPT } from "./syncTiming";
import { syncWork } from "./syncWork";
import { testClock } from "./testing/syncDevices";

beforeEach(() => void vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] }));
afterEach(() => void vi.useRealTimers());

const TODAY = "2026-11-16";

async function scheduler({ line = true } = {}) {
  const clock = testClock(Date.UTC(2026, 10, 16, 8));
  const { rt } = await raceDevice(5, clock);
  await setSync(rt, "relay", { on: true });
  const cloud = memoryCloud("a", { sequenced: true, skipEchoWrites: true });
  const inner = cloud.backend();
  const seen = { line: [] as boolean[], lists: 0, writes: 0, uploads: true, reads: true };
  const says = { change: () => undefined as void, live: (_: LiveState) => undefined as void };
  const backend: SyncBackend = {
    ...inner,
    list: (since) => (seen.lists++, inner.list(since)),
    read: async (...args) => (seen.reads ? inner.read(...args) : { kind: "pending" }),
    write: async (...args) => (seen.writes++, seen.uploads ? inner.write(...args) : { kind: "failed" }),
    onChange: (listener) => ((says.change = () => listener(null)), () => undefined),
    live(on) {
      if (seen.line.at(-1) === on) return;
      seen.line.push(on);
      // As the channel does: closing says at once that nobody is heard any more.
      if (!on) says.live({ connected: false, others: 0, left: null, leftOn: null });
    },
    onLive: (listener) => ((says.live = listener), () => undefined),
  };
  if (!line) {
    delete backend.live;
    delete backend.onLive;
  }
  const work = syncWork(
    backend,
    { emit: () => undefined, report: (error) => expect.fail(String(error)), merged: async () => undefined },
    { key: "relay", timing: RELAY_TIMING, lock: syncLock() },
  );
  const pass = async (ms: number) => {
    for (let left = ms; left > 0; left -= 1_000) {
      clock.advance(Math.min(1_000, left));
      await vi.advanceTimersByTimeAsync(Math.min(1_000, left));
      await work.idle();
    }
  };
  const edit = async (text: string) => {
    await addTodo(rt, { text });
    work.schedule(rt);
  };
  const end = async () => {
    work.close();
    await work.idle();
    await closeRuntime(rt);
  };
  work.listen(rt);
  await work.foreground(rt);
  return { rt, cloud, work, seen, says, pass, edit, end };
}

it("keeps the line closed through a setup step, and opens a new one after it", async () => {
  const { work, seen, says, end } = await scheduler();
  says.live({ connected: true, others: 0, left: 90, leftOn: TODAY });
  let during: boolean | undefined;
  await work.exclusive(async () => void (during = seen.line.at(-1)));
  expect([during, seen.line]).toEqual([false, [true, false, true]]);
  await end();
});

it("another device's changes don't send this one's before they are due, and with the reserve left not in a hurry", async () => {
  const { seen, says, pass, edit, end } = await scheduler();
  says.live({ connected: true, others: 1, left: UPLOADS_KEPT - 1, leftOn: TODAY });
  seen.writes = 0;
  await edit("wartet");
  const before = seen.lists;
  for (let i = 0; i < 5; i++) {
    says.change();
    await pass(10_000);
  }
  expect([seen.writes, seen.lists - before]).toEqual([0, 5]);
  await pass(15_000);
  expect(seen.writes).toBeGreaterThan(0);
  await end();
});

it("without a line looks often only at first, however often the student comes back", async () => {
  const { rt, work, seen, pass, end } = await scheduler();
  const before = seen.lists;
  for (let i = 0; i < 6; i++) {
    await pass(9 * 60_000);
    work.rest();
    await work.foreground(rt);
  }
  // Ten looks at first, then one each ten minutes at most, and the six returns.
  expect(seen.lists - before).toBeLessThanOrEqual(10 + 5 + 6);
  await end();
});

it("tries a failed upload again although a newer app's file can't be read", async () => {
  const { rt, cloud, work, seen, pass, edit, end } = await scheduler();
  cloud.put("newer", "state.json", JSON.stringify({ v: 99, rows: [] }));
  await work.run(rt);
  // Unreadable alone, it is no reason to try again.
  expect([rt.device.relay.problem, work.waiting()]).toEqual(["newer-app", false]);
  seen.uploads = false;
  await edit("eins");
  await work.run(rt);
  expect([rt.device.relay.problem, work.waiting()]).toEqual(["newer-app", true]);
  seen.uploads = true;
  const before = seen.writes;
  await pass(6_000);
  expect(seen.writes).toBeGreaterThan(before);
  expect(work.waiting()).toBe(false);
  await end();
});

it("leaving waits for a sync that runs already, which may not have sent anything yet", async () => {
  const { rt, work, seen, edit, end } = await scheduler();
  seen.writes = 0;
  await edit("kurz vor dem Schließen");
  const running = work.run(rt);
  await Promise.resolve();
  expect(seen.writes).toBe(0);
  await work.flush(rt);
  expect(seen.writes).toBeGreaterThan(0);
  await running;
  await end();
});

it("looks for changes itself where the platform opens no line at all", async () => {
  const { seen, pass, end } = await scheduler({ line: false });
  const before = seen.lists;
  await pass(3 * 60_000);
  expect(seen.lists - before).toBeGreaterThanOrEqual(2);
  await end();
});

it("tries only the reading again where only that failed: the write here waits until it is due", async () => {
  const { cloud, seen, says, pass, edit, end } = await scheduler();
  says.live({ connected: true, others: 0, left: 90, leftOn: TODAY });
  seen.writes = 0;
  await edit("wartet");
  seen.reads = false;
  cloud.put("other", "state.json", JSON.stringify({ v: 1, device: "other", rows: [] }));
  says.change();
  const before = seen.lists;
  await pass(30_000);
  expect(seen.lists - before).toBeGreaterThanOrEqual(2);
  expect(seen.writes).toBe(0);
  seen.reads = true;
  await pass(40_000);
  expect(seen.writes).toBeGreaterThan(0);
  await end();
});

it("still sends what waited before a setup step that changed nothing, such as a removal that failed", async () => {
  const { work, seen, says, pass, edit, end } = await scheduler();
  says.live({ connected: true, others: 0, left: 90, leftOn: TODAY });
  seen.uploads = false;
  await edit("eins");
  await pass(61_000);
  seen.uploads = true;
  seen.writes = 0;
  await work.exclusive(async () => undefined);
  // The line stands again at once, so no look for changes sends it by the way.
  says.live({ connected: true, others: 0, left: 90, leftOn: TODAY });
  await pass(65_000);
  expect([seen.writes > 0, work.waiting()]).toEqual([true, false]);
  await end();
});
