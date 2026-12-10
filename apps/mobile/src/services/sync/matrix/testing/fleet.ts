/**
 * Test support, imported only by tests: the student's devices by kind, for the cross-platform matrix (`../*.test.ts`). A kind is
 * its backends and its gate, never a copy of a platform's code: every device runs the same runtime and `runSync`; an Apple kind
 * syncs through `memoryCloud` ("iCloud", one per student), a relay kind through the real relay backend over the real
 * `relayHttp` against the relay's HTTP fake (`relayWorld`), and its setup steps through the real keeper with the proof its
 * platform has. Only this file knows what a kind can do, so the unit that gives a kind a gate changes it here, and the matrix's
 * cases follow (`units.ts`).
 */
import { copyFileSync } from "node:fs";
import { authorizationOf, newSpaceKey, type CreationProof, type RelayPlatform } from "@studium-autopilot/relay";
import { inviteSpace, joinSpace } from "@studium-autopilot/relay/testing";
import { RELAY_DEFAULTS, type SyncKey } from "../../../../data/deviceRepo";
import { androidKeyProof, type KeyAttest } from "../../../../native/androidKeyProof";
import { appAttestProof } from "../../../../native/appAttestProof";
import { desktopCreation } from "../../../../native/desktopCreation";
import { relayHttp } from "../../../../native/relayHttp";
import { relayDeps } from "../../../relay/deps";
import { RELAY_CONSENT_VERSION, type RelayFailure } from "../../../relay/keeper";
import { relayKeychain } from "../../../relay/keychain";
import { joinRelay, reconnectRelay, setUpRelay } from "../../../relay/setup";
import { FAKE_APP_ATTEST, relayPlatformForTests, relayWorld, type RelayWorld } from "../../../relay/testing/relayWorld";
import type { Runtime } from "../../../runtime";
import { createTestEnvironment, type TestEnvironment } from "../../../testing/nodeDeps";
import type { SyncBackend } from "../../backend";
import { memoryCloud, type MemoryCloud } from "../../memoryCloud";
import { runSync, setSync, type SyncOutcome } from "../../runSync";
import { adoptContainer } from "../../../documents";
import { closeRuntime, raceDevice } from "../../testing/hookedRuntime";
import { markerOf } from "../../testing/launch";
import type { Unit } from "./units";

export type DeviceKind = "ipad-icloud" | "iphone-both" | "windows" | "android";

/** How a kind proves it may start a relay space (the design's §3.4), first choice first. */
export type Gate = "app-attest" | "android-key" | "open";

export interface KindSpec {
  /** As the cases name it. */
  name: string;
  /** The label it sends to the space. */
  label: string;
  icloud: boolean;
  relay: boolean;
  /** Its gates in the order the client tries them (the design's §3.4); empty: it has no relay. */
  gates: readonly Gate[];
  /**
   * The units its own creation waited for; empty: an iPhone's App Attest, which always created (or no relay). Android creates
   * through `open` (U-gate, then U-open) while `android-key` is off, as on the fake.
   */
  creates: readonly Unit[];
  /**
   * It has the device marker (`native/documentFiles.ts` on iOS, `documentFiles.android.ts` on Android; the Windows app has none): at
   * launch a database in another container takes a new id (docs/sync.md › A database in another container).
   */
  marker: boolean;
}

export const KINDS: Record<DeviceKind, KindSpec> = {
  "ipad-icloud": { name: "iPad (iCloud only)", label: "iPad", icloud: true, relay: false, gates: [], creates: [], marker: true },
  "iphone-both": { name: "iPhone (iCloud and relay)", label: "iPhone", icloud: true, relay: true, gates: ["app-attest", "open"], creates: [], marker: true },
  windows: { name: "Windows (relay only)", label: "PC", icloud: false, relay: true, gates: ["open"], creates: ["U-gate", "U-open"], marker: false },
  android: { name: "Android (relay only)", label: "Android", icloud: false, relay: true, gates: ["android-key", "open"], creates: ["U-gate", "U-open"], marker: true },
};

export const ALL_KINDS = Object.keys(KINDS) as DeviceKind[];

/** The fake's `open` asks a few hundred hashes: no slice of the work waits for a pause. */
const NO_PAUSE = async () => undefined;

/**
 * Android's keystore in the matrix, never asked: the fake relay has no `android-key` gate (its switch off, as until go-live), so
 * that gate's challenge is refused with `gate_off` and Android moves on to `open`.
 */
const ANDROID_KEYS: KeyAttest = { supported: () => true, attest: async () => ({ kind: "failed" }) };

/**
 * The `CreationProof` a kind's keeper gets: its platform's own provider (the design's §3.4, A064), never a stand-in for the kind.
 * The iPhone's App Attest through the fake's stand-in, then `open`; the Windows app's `open`; Android's `android-key`, then `open`.
 */
function creationOf(kind: DeviceKind, platform: RelayPlatform): CreationProof {
  if (kind === "iphone-both") return appAttestProof(platform, FAKE_APP_ATTEST, NO_PAUSE);
  if (kind === "windows") return desktopCreation(platform, NO_PAUSE);
  return androidKeyProof(platform, ANDROID_KEYS, NO_PAUSE);
}

export interface Device {
  kind: DeviceKind;
  /**
   * An app before carrying: such a device never writes another device's folder, and `oldApp.test.ts` reads its listings with a
   * shipped build's filter, which skips carriers' copies (`oldReader.ts`). False for every device but the ones a case names.
   */
  older: boolean;
  /** As the cases name it ("Android 2"). */
  name: string;
  rt: Runtime;
  env: TestEnvironment;
  /** Offline: iCloud signed out and every relay request failing. */
  online: boolean;
  /** The backends that are down for it alone while it is online: `sync`, iCloud signed out; `relay`, its requests failing. */
  down: Set<SyncKey>;
  /** Every call it made to iCloud, by method name, in order. */
  icloudCalls: string[];
  /** What its relay logged (the self-check's line), in order. */
  relayLog: string[];
  /** One sync through each of its backends that is on. */
  sync(): Promise<Partial<Record<SyncKey, SyncOutcome>>>;
}

/** How a relay space came to be: through the creator's own gate, or the invite stand-in while its gate isn't here (`via`). */
export interface Started {
  via: "own-gate" | "stand-in";
  /** The setup step's answer through its own gate: `ok`, or why it refused. */
  ownGate: "ok" | RelayFailure;
}

export interface Fleet {
  world: RelayWorld;
  icloud: MemoryCloud;
  devices: Device[];
  /**
   * A new install of `kind`, with nothing set up: its iCloud is on (same account) where it has one, its relay off. `skew`: its
   * clock runs that many ms ahead of the world's (behind when negative); the relay's server and its requests keep the world's.
   * `platform`: its relay's crypto, WebCrypto as every kind's passes the self-check by default; another is a device whose
   * binding differs (a broken expo-crypto).
   */
  add(
    kind: DeviceKind,
    options?: { name?: string; env?: TestEnvironment; secrets?: TestEnvironment["secrets"]; skew?: number; platform?: RelayPlatform },
  ): Promise<Device>;
  /** `device` sets up a relay space through its own gate; where that refuses and `standIn`, through the fake's invite gate. */
  start(device: Device, standIn?: boolean): Promise<Started>;
  /** `device` joins the space by a code that `from` (a member) shows. */
  join(device: Device, from: Device): Promise<void>;
  /**
   * `device` holds the space of `from` (a member) as a member does, its own slot and S kept and its relay on, without its own steps:
   * a member whose platform changed after it joined (an update).
   */
  admit(device: Device, from: Device): Promise<void>;
  /** "Alle Geräte trennen und neu verbinden" on `device`. */
  reconnect(device: Device): Promise<"ok" | RelayFailure>;
  /**
   * A copy of `device`'s database on a new install (a backup restored, a device transfer), nothing in its Keychain: a new id where
   * the kind has the device marker, the same id where it hasn't.
   */
  restore(device: Device, kind?: DeviceKind): Promise<Device>;
  /** The app deleted and installed again: a new database, the Keychain as the platform keeps it (iOS: kept; others: empty). */
  reinstall(device: Device): Promise<Device>;
  /** What both backends hold now: each file and its version (iCloud's by path, the relay's by pathId). */
  files(): Promise<string>;
  /** Takes `device` out of the fleet's syncs and closes its runtime (sold, reset, the app deleted). */
  retire(device: Device): Promise<void>;
  close(): Promise<void>;
}

/** Each device its own random numbers, so ids differ between devices as on real ones. */
let seeds = 0;

/** `backend`, writing the name of every method called on it into `calls`. */
const logged = (backend: SyncBackend, calls: string[]): SyncBackend =>
  new Proxy(backend, {
    get(target, property, receiver) {
      const value: unknown = Reflect.get(target, property, receiver);
      if (typeof value !== "function") return value;
      return (...args: unknown[]) => {
        calls.push(String(property));
        return (value as (...args: unknown[]) => unknown).apply(target, args);
      };
    },
  });

/** `older`: the kinds whose devices run the older app (`Device.older`). */
export async function fleet(options: { older?: readonly DeviceKind[] } = {}): Promise<Fleet> {
  const world = await relayWorld();
  const icloud = memoryCloud("icloud-student");
  const devices: Device[] = [];
  const counts = new Map<DeviceKind, number>();
  const closed = new Set<Runtime>();
  const older = new Set(options.older ?? []);

  const add: Fleet["add"] = async (kind, given = {}) => {
    const spec = KINDS[kind];
    const env = given.env ?? createTestEnvironment();
    const secrets = given.secrets ?? env.secrets;
    const count = (counts.get(kind) ?? 0) + 1;
    counts.set(kind, count);
    const name = given.name ?? (count === 1 ? spec.label : `${spec.label} ${count}`);
    const device = { kind, name, env, online: true, down: new Set<SyncKey>(), icloudCalls: [] as string[], relayLog: [] as string[], older: older.has(kind) } as Device;
    const up = (key: SyncKey) => () => device.online && !device.down.has(key);
    // The store's relay deps as `world.deps` makes them, over this device's own platform.
    const platform = given.platform ?? relayPlatformForTests;
    const relay = spec.relay
      ? relayDeps({
          http: relayHttp(world.fake.origin, world.fetch(up("relay"), env)),
          platform,
          creation: creationOf(kind, platform),
          secrets,
          clock: world.clock,
          onError: (error) => void world.errors.push(error),
          log: (line) => void device.relayLog.push(line),
        })
      : {};
    const skew = given.skew ?? 0;
    const clock = skew === 0 ? world.clock : { now: () => world.clock.now() + skew, advance: (ms: number) => world.clock.advance(ms) };
    const { rt } = await raceDevice(7919 * ++seeds, clock, env, { secrets, ...relay, ...(spec.marker ? { deviceMarker: markerOf(env) } : {}) });
    // What the app does with the container at launch, before any sync.
    await adoptContainer(rt);
    device.rt = rt;
    if (!spec.icloud) await setSync(rt, "sync", { on: false });
    const icloudBackend = logged(icloud.backend({ online: up("sync") }), device.icloudCalls);
    device.sync = async () => {
      const outcomes: Partial<Record<SyncKey, SyncOutcome>> = {};
      if (spec.icloud) outcomes.sync = await runSync(rt, icloudBackend);
      if (spec.relay && rt.deps.relay) outcomes.relay = await runSync(rt, rt.deps.relay, null, "relay");
      return outcomes;
    };
    devices.push(device);
    return device;
  };

  const self: Fleet = {
    world,
    icloud,
    devices,
    add,
    async start(device, standIn = true) {
      const made = await setUpRelay(device.rt, KINDS[device.kind].label);
      if (made.kind === "ok") return { via: "own-gate", ownGate: "ok" };
      if (!standIn) return { via: "own-gate", ownGate: made.reason };
      // The stand-in: a space through the fake's invite gate, kept and switched on as the setup step keeps one it made.
      const member = await inviteSpace(world.fake.fetch, world.fake.origin, world.fake.invite);
      await relayKeychain(device.rt.deps.secrets).saveSpace({ space: member.space, slot: member.slot, token: member.token, key: newSpaceKey(relayPlatformForTests) });
      const now = device.rt.deps.clock.now();
      await setSync(device.rt, "relay", { ...RELAY_DEFAULTS, on: true, consent: { version: RELAY_CONSENT_VERSION, at: now }, devices: 1 });
      return { via: "stand-in", ownGate: made.reason };
    },
    async join(device, from) {
      const issued = await from.rt.deps.relaySetup?.issueCode(KINDS[from.kind].label);
      if (issued?.kind !== "code") throw new Error(`${from.name} shows no code: ${JSON.stringify(issued)}`);
      const joined = await joinRelay(device.rt, issued.code, KINDS[device.kind].label);
      if (joined.kind !== "joined") throw new Error(`${device.name} didn't join: ${JSON.stringify(joined)}`);
    },
    async admit(device, from) {
      const held = await relayKeychain(from.rt.deps.secrets).space();
      if (!held) throw new Error(`${from.name} holds no space`);
      const member = await joinSpace(world.fake.fetch, world.fake.origin, { ...held, authorization: authorizationOf(held) });
      await relayKeychain(device.rt.deps.secrets).saveSpace({ space: member.space, slot: member.slot, token: member.token, key: held.key });
      const now = device.rt.deps.clock.now();
      await setSync(device.rt, "relay", { ...RELAY_DEFAULTS, on: true, consent: { version: RELAY_CONSENT_VERSION, at: now }, devices: null });
    },
    async reconnect(device) {
      const made = await reconnectRelay(device.rt, KINDS[device.kind].label);
      return made.kind === "ok" ? "ok" : made.reason;
    },
    async restore(device, kind = device.kind) {
      const env = createTestEnvironment();
      // The backup holds what the database committed: the log folded into the file first, as SQLite's backup takes it.
      await device.rt.db.exec("PRAGMA wal_checkpoint(TRUNCATE)");
      copyFileSync(device.env.dbPath, env.dbPath);
      return add(kind, { name: `${device.name} (restored)`, env });
    },
    async reinstall(device) {
      await self.retire(device);
      // iOS keeps Keychain items when the app is deleted; Android's SecureStore and the Windows app's vault start empty.
      const keeps = device.kind === "iphone-both" || device.kind === "ipad-icloud";
      return add(device.kind, { name: `${device.name} (reinstalled)`, ...(keeps ? { secrets: device.env.secrets } : {}) });
    },
    async files() {
      const relay = await world.fake.rows<{ path: string; version: number | null }>("SELECT path, version FROM relay_file ORDER BY path");
      return JSON.stringify([[...icloud.files].map(([path, file]) => [path, file.version]), relay.map((file) => [file.path, file.version])]);
    },
    async retire(device) {
      devices.splice(devices.indexOf(device), 1);
      if (!closed.has(device.rt)) {
        closed.add(device.rt);
        await closeRuntime(device.rt);
      }
    },
    async close() {
      for (const device of devices.splice(0)) {
        if (closed.has(device.rt)) continue;
        closed.add(device.rt);
        await closeRuntime(device.rt);
      }
    },
  };
  return self;
}
