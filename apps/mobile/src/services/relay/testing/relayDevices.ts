/**
 * Test support, imported only by tests: the student's devices as runtimes (each on its own database and Keychain, one clock, the
 * relay fake's), each a member of one relay space with its switch on and the real relay backend, and what each holds of the
 * student's data for comparing devices.
 */
import { authorizationOf } from "@studium-autopilot/relay";
import { openNodeDb } from "../../../data/testing/nodeDb";
import type { Runtime } from "../../runtime";
import type { SyncBackend } from "../../sync/backend";
import { runSync, setSync, type SyncOutcome } from "../../sync/runSync";
import { closeRuntime, raceDevice } from "../../sync/testing/hookedRuntime";
import { createTestEnvironment } from "../../testing/nodeDeps";
import type { RelayWorld } from "./relayWorld";

export interface RelayDevice {
  rt: Runtime;
  dbPath: string;
  backend: SyncBackend;
  online: boolean;
  /** A sync through the relay. */
  sync(): Promise<SyncOutcome>;
  /** The requests this device sent since the last call. */
  sentSince(): string[];
}

const open: Runtime[] = [];

/** Closes every device the test opened (in `afterEach`). */
export async function closeDevices(): Promise<void> {
  for (const rt of open.splice(0)) await closeRuntime(rt);
}

/** A device in `world`'s space, with the relay on; `connect` false: not a member (no Keychain item). */
export async function relayDevice(world: RelayWorld, seed: number, connect = true): Promise<RelayDevice> {
  const env = createTestEnvironment();
  const { rt } = await raceDevice(seed, world.clock, env);
  open.push(rt);
  const space = connect ? await world.connect(rt.deps.secrets) : null;
  const authorization = space ? authorizationOf(space) : null;
  await setSync(rt, "relay", { on: true });
  let seen = world.sent.length;
  const device: RelayDevice = {
    rt,
    dbPath: env.dbPath,
    online: true,
    backend: world.backend(rt.deps.secrets, () => device.online),
    sync: () => runSync(rt, device.backend, null, "relay"),
    sentSince() {
      const mine = world.sent.slice(seen).filter((request) => request.headers.authorization === authorization);
      seen = world.sent.length;
      return mine.map(
        (request) => `${request.method} ${new URL(request.url).pathname.replace(/files\/[\w-]{22}$/, "files/:id")}`,
      );
    },
  };
  return device;
}

/** What a device's database holds of the student's data: equal on devices that synced. */
export async function heldData(device: RelayDevice) {
  const db = openNodeDb(device.dbPath);
  try {
    return {
      rows: await db.all("SELECT kind, key, value, deleted, updated_at, updated_by FROM user_row ORDER BY kind, key"),
      events: await db.all<{ id: string; kind: string }>("SELECT id, kind FROM learning_event ORDER BY id"),
      cards: await db.all("SELECT * FROM card_state ORDER BY card_id"),
    };
  } finally {
    await db.close();
  }
}
