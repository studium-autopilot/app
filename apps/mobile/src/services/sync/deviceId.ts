/**
 * A device's new id (docs/sync.md › One id on two devices, › A database in another container): what a sync takes when another
 * device writes its folder, and what a database takes before any sync when it came into another container (a backup restored, a
 * transfer) or was emptied. Under the new id it writes its own folder anew; the old folder is another device's, read like any
 * other and written only by carrying (`carry.ts`), so a listing that is behind never lets it write over a file there.
 */
import {
  NO_OWN_FILES,
  saveDeviceValues,
  type DeviceValues,
  type SyncKey,
  type SyncValues,
} from "../../data/deviceRepo";
import { loadLearning } from "../../data/learningRepo";
import { randomId } from "../randomId";
import type { Runtime } from "../runtime";

/** Every backend's marks (device values `sync`, iCloud's, and `relay`): a new device id resets what each says this device wrote. */
const SYNC_KEYS: readonly SyncKey[] = ["sync", "relay"];

/** A device id this device never had. */
export function newDeviceId(rt: Runtime): string {
  const id = `d${randomId(rt.deps.random, 12)}`;
  return id === rt.device.deviceId ? newDeviceId(rt) : id;
}

/**
 * The device values under `id`: every backend's marks without what this device wrote there (it writes its files anew), and the
 * container's unmarked id following it, so a container whose marker can't be written renames its database once.
 */
export function renamedValues(rt: Runtime, id: string): Pick<DeviceValues, "deviceId" | "unmarkedId" | SyncKey> {
  const marks = Object.fromEntries(SYNC_KEYS.map((key) => [key, { ...rt.device[key], ...NO_OWN_FILES }])) as Record<
    SyncKey,
    SyncValues
  >;
  return {
    deviceId: id,
    unmarkedId: rt.device.unmarkedId === rt.device.deviceId ? id : rt.device.unmarkedId,
    ...marks,
  };
}

/**
 * At launch, in a container without the device marker (`adoptContainer`), before any sync: a database this container didn't make
 * (a backup restored on this or another phone, a transfer) takes a new id. Its old folder may hold what it never read: the old
 * install's writes after the backup, which a first listing that is behind doesn't show. A database made in this launch, or one
 * that took its id in this container already (its marker couldn't be written), keeps its id. True when it took one.
 */
export async function adoptDatabase(rt: Runtime): Promise<boolean> {
  if (rt.device.unmarkedId === rt.device.deviceId) return false;
  const values = renamedValues(rt, newDeviceId(rt));
  values.unmarkedId = values.deviceId;
  await rt.db.transaction((tx) => saveDeviceValues(tx, values));
  rt.stamper.rename(values.deviceId);
  rt.device = { ...rt.device, ...values };
  rt.learning = await loadLearning(rt.db, values.deviceId);
  return true;
}

/** The marker is written: the next launch without it is another container's. */
export async function containerMarked(rt: Runtime): Promise<void> {
  if (rt.device.unmarkedId === null) return;
  rt.device = { ...rt.device, unmarkedId: null };
  await rt.db.transaction((tx) => saveDeviceValues(tx, { unmarkedId: null }));
}
