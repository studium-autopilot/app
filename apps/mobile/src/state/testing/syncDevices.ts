/**
 * Test support, imported only by tests: the student's devices on one in-memory cloud (`services/sync/memoryCloud.ts`), each an
 * app store on its own `node:sqlite` file with its own device id, all on one clock the test moves, and what each holds in its
 * database (rows, the learning log and its caches) for comparing devices.
 */
import type { Clock } from "@studium-autopilot/core";
import { openNodeDb } from "../../data/testing/nodeDb";
import type { SyncBackend } from "../../services/sync/backend";
import type { DeviceConditions, MemoryCloud } from "../../services/sync/memoryCloud";
import { createTestEnvironment, type TestEnvironment } from "../../services/testing/nodeDeps";
import { createAppStore, type AppStoreHandle } from "../appStore";

export interface Device {
  env: TestEnvironment;
  store: AppStoreHandle;
  /** How often its syncs listed the cloud: once per sync that found it available. */
  listings(): number;
}

/** A clock the test moves; every device reads it. */
export function testClock(start: number): Clock & { advance(ms: number): void } {
  let now = start;
  return { now: () => now, advance: (ms) => void (now += ms) };
}

let seeds = 0;

/**
 * A device with its own random source (so its own device id); `cloud` absent: a binary without the iCloud module. Reopening
 * the same `env` is a restart of that device. `wrap` changes its backend (a read that waits for the test).
 */
export function openDevice(
  clock: Clock,
  cloud: MemoryCloud | null,
  conditions: Partial<DeviceConditions> = {},
  env: TestEnvironment = createTestEnvironment(),
  wrap: (backend: SyncBackend) => SyncBackend = (backend) => backend,
): Device {
  let seed = 1000 + 7919 * ++seeds;
  let listings = 0;
  const backend = cloud?.backend(conditions);
  const store = createAppStore({
    ...env.deps(clock),
    random: () => (seed = (seed * 48271) % 2147483647) / 2147483647,
    ...(backend ? { sync: wrap({ ...backend, list: (since) => (listings++, backend.list(since)) }) } : {}),
    autoRefresh: false,
  });
  return { env, store, listings: () => listings };
}

/** What a device's database holds of the student's data: equal on two devices that synced. */
export async function held(env: TestEnvironment) {
  const db = openNodeDb(env.dbPath);
  try {
    return {
      rows: await db.all("SELECT kind, key, value, deleted, updated_at, updated_by FROM user_row ORDER BY kind, key"),
      events: await db.all<{ id: string; kind: string }>("SELECT id, kind FROM learning_event ORDER BY id"),
      cards: await db.all("SELECT * FROM card_state ORDER BY card_id"),
      reviews: await db.all("SELECT * FROM review_log ORDER BY event_id"),
    };
  } finally {
    await db.close();
  }
}

/** Rates the session's cards in turn with `ratings`, then undoes the last `undo` of them. */
export async function learn(
  store: AppStoreHandle,
  deckId: string,
  ratings: readonly (1 | 2 | 3 | 4)[],
  undo = 0,
): Promise<void> {
  const session = await store.actions.learning.startLearning({ deckId });
  for (const rating of ratings) {
    if (!session.getSnapshot().card) break;
    await session.answer(rating, 4000);
  }
  for (let i = 0; i < undo; i++) await session.undo();
  session.close();
}
