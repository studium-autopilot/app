/**
 * Test support, imported only by tests: the student's devices open side by side, each an app store on its own database, on our
 * relay's fake with its live line, in iCloud, or on both, all on one clock and fake timers the test moves (`pass`).
 */
import { vi } from "vitest";
import type { RelayWorld } from "../../services/relay/testing/relayWorld";
import type { MemoryCloud } from "../../services/sync/memoryCloud";
import { setSync } from "../../services/sync/runSync";
import { closeRuntime, raceDevice } from "../../services/sync/testing/hookedRuntime";
import { createTestEnvironment, type TestEnvironment } from "../../services/testing/nodeDeps";
import { createAppStore, type AppStoreHandle } from "../appStore";

export interface Side {
  env: TestEnvironment;
  store: AppStoreHandle;
  online: boolean;
  front: boolean;
  /** What it sent to the relay since the last call: the methods. */
  sent(): string[];
}

const open: Side[] = [];

/** So many turns in a row without a sync: the steps of a handshake, each a job of its own, lie between two syncs. */
const QUIET_TURNS = 12;

export function fakeTimers(): void {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
}

export async function closeAll(): Promise<void> {
  while (open.length) await open.pop()?.store.close();
  vi.useRealTimers();
}

/** A device by its own `seed` (its ids), on the relay, in iCloud (`cloud`), or both. */
export async function sideDevice(
  world: RelayWorld,
  seed: number,
  { relay = true, cloud = null }: { relay?: boolean; cloud?: MemoryCloud | null } = {},
): Promise<Side> {
  const env = createTestEnvironment();
  const { rt } = await raceDevice(seed, world.clock, env);
  const space = relay ? await world.connect(env.secrets) : null;
  if (relay) await setSync(rt, "relay", { on: true });
  await closeRuntime(rt);
  let seen = 0;
  // Its own ids: the environment's random source is the same on every device.
  let state = seed * 7_919;
  const side: Side = {
    env,
    online: true,
    front: true,
    store: undefined as unknown as AppStoreHandle,
    sent() {
      const mine = world.sent
        .filter((one) => space && one.headers.authorization?.endsWith(space.token))
        .map((one) => one.method);
      return mine.slice(seen, (seen = mine.length));
    },
  };
  side.store = createAppStore({
    ...env.deps(world.clock),
    random: () => (state = (state * 48271) % 2147483647) / 2147483647,
    ...(relay ? { relay: world.backend(env.secrets, () => side.online) } : {}),
    ...(cloud ? { sync: cloud.backend({ online: () => side.online }) } : {}),
    inForeground: () => side.front,
    autoRefresh: false,
  });
  open.push(side);
  return side;
}

/**
 * One turn of the machine's work: the relay's sealing and opening runs on Node's four worker threads, so a job for each of them
 * comes back after what was waiting there before. On a busy machine that takes longer, and this with it; a fixed time would let
 * the simulated clock run ahead of the work.
 */
async function turn(): Promise<void> {
  await Promise.all([0, 1, 2, 3].map(() => crypto.subtle.digest("SHA-256", new Uint8Array(1))));
  await new Promise((resume) => setImmediate(resume));
}

/** The work the timers started is done: no store syncs, and nothing else (the line's handshake) ended within the last turns. */
async function settled(): Promise<void> {
  for (let quiet = 0; quiet < QUIET_TURNS;) {
    await turn();
    const busy = open.some(({ store }) => {
      const { settings } = store.getSnapshot();
      return settings.relay.running || settings.sync.running;
    });
    quiet = busy ? 0 : quiet + 1;
  }
}

/** `ms` pass on the devices' clock and timers, with the work between them done; long waits in longer steps. */
export async function pass(world: RelayWorld, ms: number): Promise<void> {
  const step = ms >= 20_000 ? 1_000 : 250;
  for (let left = ms; left > 0; left -= step) {
    world.clock.advance(Math.min(step, left));
    await vi.advanceTimersByTimeAsync(Math.min(step, left));
    await settled();
  }
}
