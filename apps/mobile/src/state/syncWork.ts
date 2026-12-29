/**
 * When the store syncs through one backend with the student's other devices: at launch and coming to the
 * foreground, a while after a synced write (`schedule`, from the device clock's stamps; how long is the backend's `SyncTiming`),
 * when the app goes to the background with a write still waiting, in the background task, and soon after another device changed
 * a file while the app runs. One sync at a time, across backends too (`SyncLock`): asked for while one runs, it runs once more
 * after it. Without a backend (a binary without the iCloud module) nothing runs.
 */
import type { SyncKey } from "../data/deviceRepo";
import { runSync, setSync, syncing, type Merged } from "../services/sync/runSync";
import type { LiveState, SyncBackend } from "../services/sync/backend";
import type { Runtime } from "../services/runtime";
import type { SyncLock } from "./syncLock";
import {
  foregroundDue,
  HURRIED_WITHIN_MS,
  hurriedTiming,
  LOOK_MS,
  lookDelay,
  RETRY_MS,
  STUDENTS_PROBLEMS,
  syncDue,
  type SyncTiming,
} from "./syncTiming";

/**
 * The background task's sync reads only what comes within this time from the task's start: the refresh before it may have used
 * its 25 s, and each read could wait 20 s for a file's bytes. What is left is read at the next sync.
 */
export const BACKGROUND_SYNC_MS = 30_000;

export interface SyncHooks {
  emit(): void;
  report(error: unknown): void;
  /** After a merge brought something: reminders, widgets, open sessions, a first refresh. */
  merged(r: Runtime, merged: Merged): Promise<void>;
}

export interface SyncWork {
  /** Syncs now, or joins the sync running and runs once more after it. */
  run(r: Runtime): Promise<void>;
  /** The background task's sync, `startedAt` the task's start (`BACKGROUND_SYNC_MS`). */
  background(r: Runtime, startedAt: number): Promise<void>;
  /** Syncs after `delay` (the timing's `writeDelayMs`); a later call moves it, within the timing's `maxWriteWaitMs`. */
  schedule(r: Runtime, delay?: number): void;
  /** A scheduled sync waits (a write not yet sent), or one that didn't get through waits to be tried again. */
  waiting(): boolean;
  /**
   * Coming to the foreground (at launch too): syncs, unless it did within the timing's `foregroundEveryMs`, and as often, outside
   * demo mode, deletes on the server what the backend deletes whatever its switch (`SyncBackend.cleanUp`).
   */
  foreground(r: Runtime): Promise<void>;
  /**
   * A scheduled sync runs now (the app goes to the background, the Windows app closes); one that runs already is waited for, since
   * it may not have sent anything yet. Nothing when there is neither.
   */
  flush(r: Runtime): Promise<void>;
  /** The app left the front (after `flush`): the live line closes and nothing looks for changes. */
  rest(): void;
  /** Listens for other devices' changes while the app runs; this device's own uploads don't count. */
  listen(r: Runtime): void;
  /** Einstellungen' switch. On syncs at once; off stops reading and writing and deletes nothing. */
  setOn(r: Runtime, on: boolean): Promise<void>;
  /** Resolves once no sync and no clean-up runs. */
  idle(): Promise<void>;
  /**
   * `step` while no sync of any backend runs (the one `SyncLock`), this backend's scheduled sync put off until after it and its clean-ups done:
   * the relay's setup steps, which change the space and the marks a sync writes. A sync asked for meanwhile runs after it.
   */
  exclusive<T>(step: () => Promise<T>): Promise<T>;
  close(): void;
}

export interface SyncWorkOptions {
  /** The device value with this backend's switch and marks. */
  key: SyncKey;
  timing: SyncTiming;
  lock: SyncLock;
}

export function syncWork(
  backend: SyncBackend | undefined,
  hooks: SyncHooks,
  { key, timing, lock }: SyncWorkOptions,
): SyncWork {
  let running: Promise<void> | null = null;
  /** What runs once more after the sync running; "read": only what the others changed. */
  let again: "read" | "full" | null = null;
  let timer: ReturnType<typeof setTimeout> | null = null;
  /** When the write that waits was first asked for, until a sync that writes starts; null: none waits. */
  let since: number | null = null;
  let lastForeground: number | null = null;
  let unlisten: (() => void) | null = null;
  let unlive: (() => void) | null = null;
  let closed = false;
  let front = false;
  /** The runtime as last seen, for what the live line brings. */
  let watched: Runtime | null = null;
  let live: LiveState = { connected: false, others: 0, left: null, leftOn: null };
  let hurried: number[] = [];
  let look: ReturnType<typeof setTimeout> | null = null;
  let looks: number[] = [];
  /** Set for another device's change. */
  let ring: ReturnType<typeof setTimeout> | null = null;
  /** The relay's setup step runs: the line stays closed, whatever is heard meanwhile (`exclusive`). */
  let stepping = false;

  /** The live line stands while the app is in front with the switch on; without it, the next look is set. */
  const watch = (r: Runtime | null = watched) => {
    watched = r;
    const on = r !== null && front && !closed && !stepping && syncing(r, key);
    backend?.live?.(on);
    if (look) clearTimeout(look);
    look = null;
    if (!on || !timing.looks || live.connected) return;
    look = setTimeout(
      () => {
        look = null;
        const now = r.deps.clock.now();
        looks = [...looks.filter((at) => now - at < LOOK_MS.within), now];
        // One that waits to be tried again looks as well.
        if (retry === null) void take(r);
        else watch();
      },
      lookDelay(looks, r.deps.clock.now()),
    );
  };
  const heard = (next: LiveState) => {
    const joined = next.others > live.others;
    const changed = next.connected !== live.connected;
    live = next;
    if (changed) watch();
    // Another device just opened, or the network is back: what waits here goes now, not in a minute.
    if (watched && (joined || (changed && next.connected && retry !== null))) void work.flush(watched);
  };
  /** The wait after a sync that didn't get through, and how many in a row didn't. */
  let retry: ReturnType<typeof setTimeout> | null = null;
  let failures = 0;
  /** The last sync that was to write didn't get through. */
  let unsent = false;

  const clearRetry = () => {
    if (retry) clearTimeout(retry);
    retry = null;
  };
  const settle = (r: Runtime, through: boolean, write: boolean) => {
    clearRetry();
    if (write) unsent = !through;
    const { problem } = r.device[key];
    if (through || closed || !syncing(r, key) || (problem !== null && STUDENTS_PROBLEMS.has(problem))) {
      failures = 0;
      return;
    }
    const wait = RETRY_MS[Math.min(failures, RETRY_MS.length - 1)] ?? 0;
    failures++;
    retry = setTimeout(() => {
      retry = null;
      // One that only read tries only that again: what was written here since waits for when it is due.
      void (unsent ? work.run(r) : take(r));
    }, wait);
  };

  /** Set for what a sync that got through left for a later time (`SyncOutcome.due`). */
  let left: ReturnType<typeof setTimeout> | null = null;
  const leave = (r: Runtime, due: number | null) => {
    if (left) clearTimeout(left);
    left = null;
    if (due === null || closed) return;
    left = setTimeout(
      () => {
        left = null;
        void work.run(r);
      },
      Math.max(0, due - r.deps.clock.now()),
    );
  };

  const clear = () => {
    if (timer) clearTimeout(timer);
    timer = null;
    since = null;
  };

  const clearRing = () => {
    if (ring) clearTimeout(ring);
    ring = null;
  };

  /** The time the background task's sync's reads end by; null: none. */
  let until: number | null = null;
  /** When this sync's reads end: the background task's time, or the timing's own from the sync's start, whichever comes first. */
  const readsEnd = (r: Runtime): number | null => {
    const own = timing.readsWithinMs === null ? null : r.deps.clock.now() + timing.readsWithinMs;
    return own === null || until === null ? (own ?? until) : Math.min(own, until);
  };

  /** The backend's clean-ups, one after the other; never in demo mode, whose data is invented. */
  let cleaning: Promise<void> = Promise.resolve();
  const cleanUp = (r: Runtime): Promise<void> => {
    if (!backend?.cleanUp || closed) return cleaning;
    if (r.device.demo) return cleaning;
    const one = backend;
    cleaning = cleaning.then(() => one.cleanUp?.()).catch((error: unknown) => hooks.report(error));
    return cleaning;
  };

  async function once(r: Runtime, sync: SyncBackend, write: boolean): Promise<void> {
    await lock.hold(async () => {
      if (!syncing(r, key)) return;
      // What waits goes with this one, a hurried upload if another device is open; a change from now on is asked for anew.
      if (write && since !== null) {
        const now = r.deps.clock.now();
        if (live.others > 0) hurried = [...hurried.filter((at) => now - at < HURRIED_WITHIN_MS), now];
        clear();
      }
      r.sync.running = { ...r.sync.running, [key]: true };
      hooks.emit();
      let through = false;
      let due: number | null = null;
      try {
        const outcome = await runSync(r, sync, readsEnd(r), key, { write });
        through = outcome.kind === "skipped" || (outcome.kind === "synced" && outcome.complete);
        if (outcome.kind === "synced") due = outcome.due;
        if (outcome.kind === "synced" && (outcome.merged.data || outcome.merged.documents))
          await hooks.merged(r, outcome.merged);
      } catch (error) {
        hooks.report(error);
      } finally {
        r.sync.running = { ...r.sync.running, [key]: false };
        settle(r, through, write);
        leave(r, due);
        watch(r);
        hooks.emit();
      }
    });
  }

  function start(r: Runtime, how: "read" | "full"): Promise<void> {
    if (!backend || closed) return Promise.resolve();
    if (running) {
      if (again !== "full") again = how;
      return running;
    }
    const sync = backend;
    running = (async () => {
      let next: typeof again = how;
      while (next !== null && !closed) {
        again = null;
        await once(r, sync, next === "full");
        next = again;
      }
    })().finally(() => {
      running = null;
    });
    return running;
  }
  /** Takes in what the others changed; this device's own writes that wait stay for when they are due (`changesOnlyRead`). */
  const take = (r: Runtime) => start(r, timing.changesOnlyRead && since !== null ? "read" : "full");

  const work: SyncWork = {
    run: (r) => start(r, "full"),
    async background(r, startedAt) {
      until = startedAt + BACKGROUND_SYNC_MS;
      try {
        await work.run(r);
      } finally {
        until = null;
      }
    },
    schedule(r, given) {
      if (!backend || closed || !syncing(r, key)) return;
      const now = r.deps.clock.now();
      const own = hurriedTiming(timing, live, hurried, now);
      const due = syncDue(own, now, since, given ?? own.writeDelayMs);
      const first = since ?? now;
      clear();
      since = first;
      timer = setTimeout(
        () => {
          timer = null;
          void work.run(r);
        },
        Math.max(0, due - now),
      );
    },
    waiting: () => since !== null || retry !== null,
    async foreground(r) {
      front = true;
      watch(r);
      const now = r.deps.clock.now();
      if (!foregroundDue(timing, now, lastForeground)) return;
      lastForeground = now;
      // The student is back: the waits between tries start over.
      failures = 0;
      await Promise.all([cleanUp(r), work.run(r)]);
      // One that didn't get through isn't the foreground's sync: the next return tries again at once.
      if (retry !== null) lastForeground = null;
    },
    async flush(r) {
      if (work.waiting()) await work.run(r);
      else await running;
    },
    rest() {
      front = false;
      watch();
    },
    listen(r) {
      unlive ??= backend?.onLive?.(heard) ?? null;
      // iCloud reports this device's own uploads too, about once a second while one runs: they bring nothing to read.
      unlisten ??=
        backend?.onChange((devices) => {
          if (devices !== null && devices.every((device) => device === r.device.deviceId)) return;
          if (closed || !syncing(r, key)) return;
          clearRing();
          ring = setTimeout(() => {
            ring = null;
            void take(r);
          }, timing.changeDelayMs);
        }) ?? null;
    },
    async setOn(r, on) {
      await setSync(r, key, { on, problem: null });
      if (on) await work.run(r);
      else {
        clear();
        clearRing();
        clearRetry();
        watch(r);
      }
    },
    idle: async () => {
      await running;
      await cleaning;
    },
    exclusive(step) {
      const waits = work.waiting();
      clear();
      clearRing();
      clearRetry();
      // Taken at once, so a sync asked for after the step runs after it; the clean-ups take no lock and are waited for inside.
      return lock.hold(async () => {
        await cleaning;
        // The step may change the space or leave it: the line belongs to the one before.
        stepping = true;
        watch();
        try {
          return await step();
        } finally {
          stepping = false;
          watch();
          // What waited before the step still does where the space stands; a step that made another one syncs at once anyway.
          if (waits && watched) work.schedule(watched);
        }
      });
    },
    close() {
      closed = true;
      clear();
      if (left) clearTimeout(left);
      clearRing();
      clearRetry();
      watch();
      unlive?.();
      unlive = null;
      unlisten?.();
      unlisten = null;
    },
  };
  return work;
}
