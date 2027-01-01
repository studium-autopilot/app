/**
 * Test support, imported only by tests: app stores with the relay's deps over the fake (`relayWorld.ts`), each on its own database
 * and Keychain, signed up as a student would be, none in a space until its own setup step puts it there.
 */
import type { SpaceSecret } from "@studium-autopilot/relay";
import type { Db } from "../../../data/db";
import { openNodeDb } from "../../../data/testing/nodeDb";
import type { AppAttest } from "../../../native/appAttest";
import type { SecretStore } from "../../../native/credentials";
import { createAppStore, type AppStoreHandle } from "../../../state/appStore";
import type { SyncBackend } from "../../sync/backend";
import { createTestEnvironment, type TestEnvironment } from "../../testing/nodeDeps";
import type { RelayKeeper } from "../keeper";
import { relayKeychain } from "../keychain";
import { iphoneCreation, type RelayWorld } from "./relayWorld";

export interface RelayStore {
  env: TestEnvironment;
  store: AppStoreHandle;
  online: boolean;
  /** The item in this device's Keychain now. */
  space(): Promise<SpaceSecret | null>;
  /** `METHOD path` of every request this device sent since it opened. */
  sent(): string[];
}

const open: AppStoreHandle[] = [];
/** Each store its own random numbers, so device ids and row keys differ between devices as on real ones. */
let seeds = 0;

/** Closes every store the test opened (in `afterEach`). */
export async function closeStores(): Promise<void> {
  while (open.length) await open.pop()?.close();
}

interface RelayStoreOptions {
  secrets?: (inner: SecretStore) => SecretStore;
  attest?: AppAttest;
  onboard?: boolean;
  env?: TestEnvironment;
  relay?: { relay: SyncBackend; relaySetup: RelayKeeper };
}

/**
 * A store with the relay's deps; `secrets` to wrap the Keychain (one that refuses), `attest` App Attest (supported by default),
 * `relay` other relay deps (the Windows app's, over its main process's channels) in place of the world's.
 */
export async function relayStore(world: RelayWorld, options: RelayStoreOptions = {}): Promise<RelayStore> {
  const env = options.env ?? createTestEnvironment();
  const secrets = options.secrets ? options.secrets(env.secrets) : env.secrets;
  const from = world.sent.length;
  const device: RelayStore = {
    env,
    online: true,
    store: undefined as unknown as AppStoreHandle,
    space: () => relayKeychain(env.secrets).space(),
    sent: () =>
      world.sent
        .slice(from)
        .filter((request) => request.device === env)
        .map(
          (request) => `${request.method} ${new URL(request.url).pathname.replace(/files\/[\w-]{22}$/, "files/:id")}`,
        ),
  };
  const deps = options.relay ?? world.deps(secrets, () => device.online, iphoneCreation(options.attest), env);
  let seed = 1000 + 7919 * ++seeds;
  const random = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
  device.store = createAppStore({ ...env.deps(world.clock), secrets, random, ...deps, autoRefresh: false });
  open.push(device.store);
  await device.store.ready;
  if (options.onboard !== false && !options.env)
    await device.store.actions.study.completeOnboarding({ studyStart: "WS 2025/26", track: "open" });
  return device;
}

/**
 * The app ended and opens again on the same installation (database and Keychain); `meanwhile` changes the database first, as a
 * crash between two writes leaves it. `options`: those it was opened with, where it had any.
 */
export async function restart(
  world: RelayWorld,
  device: RelayStore,
  meanwhile: (db: Db) => Promise<void> = async () => undefined,
  options: RelayStoreOptions = {},
): Promise<RelayStore> {
  open.splice(open.indexOf(device.store), 1);
  await device.store.close();
  const db = openNodeDb(device.env.dbPath);
  await meanwhile(db);
  await db.close();
  return relayStore(world, { ...options, env: device.env });
}
