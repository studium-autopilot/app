/**
 * When the store syncs through one backend with the student's other devices: at launch and coming to the
 * foreground, a while after a synced write (`schedule`, from the device clock's stamps; how long is the backend's `SyncTiming`),
 * when the app goes to the background with a write still waiting, in the background task, and soon after another device changed
 * a file while the app runs. One sync at a time, across backends too (`SyncLock`): asked for while one runs, it runs once more
 * after it. Without a backend (a binary without the iCloud module) nothing runs.
 */
import type { SyncKey } from "../data/deviceRepo";
import type { SyncProblem } from "./store";
import { runSync, setSync, syncing, type Merged } from "../services/sync/runSync";
import type { SyncBackend } from "../services/sync/backend";
import type { Runtime } from "../services/runtime";

/** When a backend's syncs run. */
export interface SyncTiming {
  /** After a synced write: the student may change more at once (a few ticks), so the files are written once for all of them. */
  writeDelayMs: number;
  /** Later writes move the wait, but not past this long after the first; null: no limit. */
  maxWriteWaitMs: number | null;
  /** Coming to the foreground syncs at most this often; 0: every time. */
  foregroundEveryMs: number;
  /**
   * A sync's reads end within this from its start, and what is left is read at the next sync, as in the background task: a slow
   * server that answers each read just inside its time limit would otherwise hold the one lock for every file's 20 s. Null: no
   * such end (iCloud's reads wait for downloads, each at most 20 s, and only the background task ends them).
   */
  readsWithinMs: number | null;
}

/** iCloud: writes cost nothing, so a sync follows a few seconds after the last change. */
export const ICLOUD_TIMING: SyncTiming = {
  writeDelayMs: 3_000,
  maxWriteWaitMs: null,
  foregroundEveryMs: 0,
  readsWithinMs: null,
};
/**
 * Our relay: every write counts against the free plan (R0's measurements), so it writes a minute after the last change and at
 * most 15 minutes after the first: a continuous learning session uploads every 15 minutes, and another device open meanwhile sees
 * its changes up to that late. Going to the background still writes at once. A sync's listing and reads end within 45 s of its
 * start, however slowly the relay answers; the uploads after them keep their own limits (`relayBackend.ts`).
 */
export const RELAY_TIMING: SyncTiming = {
  writeDelayMs: 60_000,
  maxWriteWaitMs: 15 * 60_000,
  foregroundEveryMs: 60_000,
  readsWithinMs: 45_000,
};

/**
 * A sync that didn't get through (offline, a file that didn't come, a refused write) is tried again after these waits, the last one
 * over and over, until one does: the student's change must not wait for their next edit or launch. A backend its server paused
 * answers from memory without a request, so a try costs nothing.
 */
export const RETRY_MS: readonly number[] = [5_000, 15_000, 60_000, 5 * 60_000, 15 * 60_000];
/** Problems only the student ends (this device removed, its key gone, a newer app needed): trying again changes nothing. */
const STUDENTS: ReadonlySet<SyncProblem> = new Set<SyncProblem>(["removed", "no-key", "newer-app"]);

/**
 * Whether coming to the foreground syncs, `last` the time of the last one it did (null: none yet): every time where the timing says
 * so, else once its interval has passed. A clock set back (by the student, or iOS correcting one that ran ahead) counts as due, so
 * no foreground sync waits until the clock passes the old time again.
 */
function foregroundDue(timing: SyncTiming, now: number, last: number | null): boolean {
  if (timing.foregroundEveryMs <= 0 || last === null) return true;
  return now < last || now - last >= timing.foregroundEveryMs;
}

/** When a scheduled sync is due, asked `delay` after `now` with the first ask still waiting since `since` (null: none waits). */
export function syncDue(timing: SyncTiming, now: number, since: number | null, delay: number): number {
  const due = now + delay;
  return timing.maxWriteWaitMs === null ? due : Math.min(due, (since ?? now) + timing.maxWriteWaitMs);
}

/**
 * One sync at a time across every backend: two syncs at once would write the same marks and device id. So a sync through one
 * backend waits while another's runs: every backend call must end within a bounded time (`SyncBackend`), or a relay request that
 * hangs would hold every iCloud sync back with it. The relay backend puts a time limit on each of its requests (listing, read,
 * write) and answers one that runs out as `unavailable`, `pending` or `failed` (`services/relay/relayBackend.ts`).
 */
export interface SyncLock {
  hold<T>(work: () => Promise<T>): Promise<T>;
}

export function syncLock(): SyncLock {
  let tail: Promise<unknown> = Promise.resolve();
  return {
    hold(work) {
      const result = tail.then(work);
      tail = result.catch(() => undefined);
      return result;
    },
  };
}
/** After another device's change: iCloud may announce one file after the other, and each one moves the wait. */
const CHANGE_DELAY_MS = 1_000;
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
  /** A scheduled sync runs now (the app goes to the background); nothing when none waits. */
  flush(r: Runtime): Promise<void>;
  /** Listens for other devices' changes while the app runs; this device's own uploads don't count. */
  listen(r: Runtime): void;
  /** Einstellungen' switch. On syncs at once; off stops reading and writing and deletes nothing. */
  setOn(r: Runtime, on: boolean): Promise<void>;
  /** Resolves once no sync and no clean-up runs. */
  idle(): Promise<void>;
  /**
   * `step` while no sync of any backend runs (the one `SyncLock`), this backend's scheduled sync cleared and its clean-ups done:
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
  let again = false;
  let timer: ReturnType<typeof setTimeout> | null = null;
  /** When the scheduled sync was first asked for; null: none waits. */
  let since: number | null = null;
  let lastForeground: number | null = null;
  let unlisten: (() => void) | null = null;
  let closed = false;
  /** The wait after a sync that didn't get through, and how many in a row didn't. */
  let retry: ReturnType<typeof setTimeout> | null = null;
  let failures = 0;

  const clearRetry = () => {
    if (retry) clearTimeout(retry);
    retry = null;
  };
  const settle = (r: Runtime, through: boolean) => {
    clearRetry();
    const { problem } = r.device[key];
    if (through || closed || !syncing(r, key) || (problem !== null && STUDENTS.has(problem))) {
      failures = 0;
      return;
    }
    const wait = RETRY_MS[Math.min(failures, RETRY_MS.length - 1)] ?? 0;
    failures++;
    retry = setTimeout(() => {
      retry = null;
      void work.run(r);
    }, wait);
  };

  const clear = () => {
    if (timer) clearTimeout(timer);
    timer = null;
    since = null;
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

  async function once(r: Runtime, sync: SyncBackend): Promise<void> {
    await lock.hold(async () => {
      if (!syncing(r, key)) return;
      r.sync.running = { ...r.sync.running, [key]: true };
      hooks.emit();
      let through = false;
      try {
        const outcome = await runSync(r, sync, readsEnd(r), key);
        through = outcome.kind === "skipped" || (outcome.kind === "synced" && outcome.complete);
        if (outcome.kind === "synced" && (outcome.merged.data || outcome.merged.documents))
          await hooks.merged(r, outcome.merged);
      } catch (error) {
        hooks.report(error);
      } finally {
        r.sync.running = { ...r.sync.running, [key]: false };
        settle(r, through);
        hooks.emit();
      }
    });
  }

  const work: SyncWork = {
    run(r) {
      if (!backend || closed) return Promise.resolve();
      if (running) {
        again = true;
        return running;
      }
      const sync = backend;
      running = (async () => {
        do {
          again = false;
          await once(r, sync);
        } while (again && !closed);
      })().finally(() => {
        running = null;
      });
      return running;
    },
    async background(r, startedAt) {
      until = startedAt + BACKGROUND_SYNC_MS;
      try {
        await work.run(r);
      } finally {
        until = null;
      }
    },
    schedule(r, delay = timing.writeDelayMs) {
      if (!backend || closed || !syncing(r, key)) return;
      const now = r.deps.clock.now();
      const due = syncDue(timing, now, since, delay);
      const first = since ?? now;
      clear();
      since = first;
      timer = setTimeout(
        () => {
          timer = null;
          since = null;
          void work.run(r);
        },
        Math.max(0, due - now),
      );
    },
    waiting: () => timer !== null || retry !== null,
    async foreground(r) {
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
      if (!work.waiting()) return;
      clear();
      await work.run(r);
    },
    listen(r) {
      // iCloud reports this device's own uploads too, about once a second while one runs: they bring nothing to read.
      unlisten ??=
        backend?.onChange((devices) => {
          if (devices !== null && devices.every((device) => device === r.device.deviceId)) return;
          work.schedule(r, CHANGE_DELAY_MS);
        }) ?? null;
    },
    async setOn(r, on) {
      await setSync(r, key, { on, problem: null });
      if (on) await work.run(r);
      else {
        clear();
        clearRetry();
      }
    },
    idle: async () => {
      await running;
      await cleaning;
    },
    exclusive(step) {
      clear();
      clearRetry();
      // Taken at once, so a sync asked for after the step runs after it; the clean-ups take no lock and are waited for inside.
      return lock.hold(async () => {
        await cleaning;
        return step();
      });
    },
    close() {
      closed = true;
      clear();
      clearRetry();
      unlisten?.();
      unlisten = null;
    },
  };
  return work;
}
