/**
 * The store's syncs through both backends: iCloud (`deps.sync`) and our relay (`deps.relay`), each with its
 * own `syncWork`, marks and timing, under one lock, so a sync through one never runs while the other's does. A backend the app
 * doesn't have runs nothing.
 */
import type { AppStoreDeps, Runtime } from "../services/runtime";
import { syncLock } from "./syncLock";
import { ICLOUD_TIMING, RELAY_TIMING } from "./syncTiming";
import { syncWork, type SyncHooks, type SyncWork } from "./syncWork";

export interface SyncWorks {
  icloud: SyncWork;
  relay: SyncWork;
  /** Both sync now (or join the sync running), one after the other. */
  run(r: Runtime): Promise<void>;
  /** After a synced write: each after its own timing. */
  schedule(r: Runtime): void;
  /** The app goes to the background: each with a write waiting sends it now, the relay first. */
  flush(r: Runtime): Promise<void>;
  /** The app left the front, after `flush`. */
  rest(): void;
  /**
   * The app comes to the foreground (at launch too): each syncs as often as its timing allows, and as often, outside demo mode,
   * deletes on its server what it deletes whatever its switch (`SyncBackend.cleanUp`: the relay's device an earlier install left).
   */
  foreground(r: Runtime): Promise<void>;
  /** The background task: the relay first when it has a write waiting (iOS may end the task early), otherwise after iCloud. */
  background(r: Runtime, startedAt: number): Promise<void>;
  listen(r: Runtime): void;
  idle(): Promise<void>;
  close(): void;
}

export function syncWorks(
  deps: Pick<AppStoreDeps, "sync" | "relay" | "relayForegroundEveryMs">,
  hooks: SyncHooks,
): SyncWorks {
  const lock = syncLock();
  /**
   * What came through one backend goes on through the other, or an iPad in iCloud and a Windows PC on the relay, joined only by this
   * iPhone, would wait for its next own change. It ends by itself: a sync that brings nothing new passes nothing on.
   */
  const passingOn = (other: () => SyncWork): SyncHooks => ({
    ...hooks,
    async merged(r, merged) {
      other().schedule(r);
      await hooks.merged(r, merged);
    },
  });
  const icloud: SyncWork = syncWork(
    deps.sync,
    passingOn(() => relay),
    { key: "sync", timing: ICLOUD_TIMING, lock },
  );
  const relayTiming = {
    ...RELAY_TIMING,
    foregroundEveryMs: deps.relayForegroundEveryMs ?? RELAY_TIMING.foregroundEveryMs,
  };
  const relay: SyncWork = syncWork(
    deps.relay,
    passingOn(() => icloud),
    { key: "relay", timing: relayTiming, lock },
  );
  const both = [icloud, relay];
  const each = async (work: (one: SyncWork) => Promise<void>, order: readonly SyncWork[] = both) => {
    await Promise.all(order.map(work));
  };
  return {
    icloud,
    relay,
    run: (r) => each((one) => one.run(r)),
    schedule: (r) => both.forEach((one) => one.schedule(r)),
    flush: (r) => each((one) => one.flush(r), [relay, icloud]),
    rest: () => both.forEach((one) => one.rest()),
    foreground: (r) => each((one) => one.foreground(r)),
    async background(r, startedAt) {
      for (const one of relay.waiting() ? [relay, icloud] : [icloud, relay]) await one.background(r, startedAt);
    },
    listen: (r) => both.forEach((one) => one.listen(r)),
    idle: () => each((one) => one.idle()),
    close: () => both.forEach((one) => one.close()),
  };
}
