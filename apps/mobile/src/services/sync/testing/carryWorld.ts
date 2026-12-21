/**
 * Test support, imported only by tests: carrying (`carry.ts`, docs/sync.md › Carrying) between two clouds in memory, "iCloud" and
 * a relay-like one whose writes count (`skipEchoWrites`, numbered listings). The carrier syncs both; another device's month
 * files are put as their device (`NAME`) or another carrier (`COPY`) wrote them. Each test file closes its worlds after each case (`closeWorlds`).
 */
import {
  decodeEventFile,
  encodeEventFile,
  eventFileName,
  eventMonth,
  type LearningEvent,
} from "@studium-autopilot/core";
import type { Runtime } from "../../runtime";
import type { SyncBackend, SyncFile } from "../backend";
import { memoryCloud, type DeviceConditions, type MemoryCloud } from "../memoryCloud";
import { runSync, setSync } from "../runSync";
import { closeRuntime, raceDevice } from "./hookedRuntime";

export const HOUR = 3_600_000;
const T0 = Date.UTC(2026, 11, 5, 9);
/** The carrier's clock: a case moves `at`, and `closeWorlds` sets it back. */
export const clock = { at: T0, now: (): number => clock.at };
export const MONTH = eventMonth(T0);
export const NAME = eventFileName(MONTH);
/** A carrier's copy of a folder's month, beside the folder's own `NAME` (written out, so a test pins the name older apps skip). */
export const COPY = `carried-${MONTH}.jsonl`;
/** An iCloud-only iPad: its folder reaches the relay only as copies carriers make. */
export const PAD = "dPad000000001";
/** A relay-only device: its folder reaches iCloud only as copies carriers make. */
export const ANDROID = "dAndroid00001";

export const rate = (device: string, seq: number, t = clock.at - HOUR, durationMs = 1000): LearningEvent => ({
  id: `${device}:${seq}.abcdefgh`,
  device,
  seq,
  t,
  kind: "rate",
  cardId: "k1",
  rating: 3,
  durationMs,
});

const runtimes: Runtime[] = [];

export async function closeWorlds(): Promise<void> {
  clock.at = T0;
  for (const rt of runtimes.splice(0)) await closeRuntime(rt);
}

export interface World {
  icloud: MemoryCloud;
  relay: MemoryCloud;
  rt: Runtime;
  /** Requests through the relay-like cloud, as `GET device/name`, `PUT device/name`. */
  sent: string[];
  relayDevices: number | undefined;
  relayConditions: Partial<DeviceConditions>;
  sync(options?: { until?: number | null; carry?: boolean }): Promise<void>;
}

/** A carrier on both clouds (the relay's space of `devices`), and the iPad's file of `events` in iCloud. */
export async function world(
  events: readonly LearningEvent[] = [rate(PAD, 1)],
  devices: number | undefined = 3,
): Promise<World> {
  const icloud = memoryCloud("icloud-1");
  const relay = memoryCloud("space-1", { sequenced: true, skipEchoWrites: true });
  const { rt } = await raceDevice(17, clock);
  runtimes.push(rt);
  await setSync(rt, "relay", { on: true });
  if (events.length > 0) icloud.put(PAD, NAME, encodeEventFile(events));
  const w: World = {
    icloud,
    relay,
    rt,
    sent: [],
    relayDevices: devices,
    relayConditions: {},
    async sync({ until = null, carry = true } = {}) {
      await runSync(rt, icloud.backend(), null, "sync", { carry });
      await runSync(rt, counted(w), until, "relay", { carry });
    },
  };
  return w;
}

/** The relay-like cloud as the carrier sees it: each request noted, and the space's devices in each full listing. */
export function counted(w: World): SyncBackend {
  const inner = w.relay.backend(w.relayConditions);
  return {
    ...inner,
    list: async (since) => {
      const listed = await inner.list(since);
      return listed.kind === "listing" && w.relayDevices !== undefined
        ? { ...listed, devices: w.relayDevices }
        : listed;
    },
    read: async (file: SyncFile, timeoutMs: number) => {
      w.sent.push(`GET ${file.device}/${file.name}`);
      return inner.read(file, timeoutMs);
    },
    write: async (device, name, text) => {
      w.sent.push(`PUT ${device}/${name}`);
      return inner.write(device, name, text);
    },
  };
}

/** The event ids in `device`'s month file on `cloud`; null when there is none, or it doesn't decode. */
export const ids = (cloud: MemoryCloud, device = PAD, name = NAME): string[] | null => {
  const file = cloud.files.get(`${device}/${name}`);
  const decoded = file ? decodeEventFile(file.text) : null;
  return decoded?.kind === "ok" ? decoded.events.map((event) => event.id) : null;
};

/** The event ids in `device`'s own month file and copy on `cloud` together, sorted. */
export const held = (cloud: MemoryCloud, device = PAD): string[] =>
  [...new Set([...(ids(cloud, device) ?? []), ...(ids(cloud, device, COPY) ?? [])])].sort();

/** The relay's PUTs of other devices' files. */
export const carries = (w: World) =>
  w.sent.filter((one) => one.startsWith("PUT ") && !one.startsWith(`PUT ${w.rt.device.deviceId}/`));
