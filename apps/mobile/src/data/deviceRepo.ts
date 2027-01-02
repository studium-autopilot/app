/** Persistence of per-device settings and status values in SQLite. */
import { NO_MIRROR, type MirrorValues } from "../services/mirror/values";
import { parseJson, type Db } from "./db";
import { SCHEMA_FLOOR_KEY } from "./migrations";
import {
  DEVICE_DEFAULTS,
  NO_CARD_PACK,
  NO_CONNECTOR,
  NO_DOCUMENT_TEXT,
  RELAY_DEFAULTS,
  SYNC_DEFAULTS,
  type ChangeNotifications,
  type ConnectorValues,
  type DeviceValues,
  type SyncValues,
} from "./deviceTypes";
import { storedMensa, type MensaValues } from "./mensaValues";
export * from "./deviceTypes";

export async function loadDeviceValues(db: Db, newDeviceId: () => string): Promise<DeviceValues> {
  const rows = await db.all<{ key: string; value: string }>("SELECT key, value FROM device_value");
  const stored = new Map(rows.map((row) => [row.key, row.value]));
  const values: Record<string, unknown> = { ...DEVICE_DEFAULTS };
  for (const key of Object.keys(DEVICE_DEFAULTS)) {
    const text = stored.get(key);
    if (text !== undefined) values[key] = parseJson(text, values[key]);
  }
  // A switch added later (documents, 22.11.) is on where the stored value predates it.
  values.changeNotifications = {
    ...DEVICE_DEFAULTS.changeNotifications,
    ...(values.changeNotifications as Partial<ChangeNotifications>),
  };
  // A link stored before decks could be sent (23.11.) has no decks yet, and its consent didn't say what an assistant sends.
  const connector = values.connector as Partial<ConnectorValues>;
  values.connector = {
    ...NO_CONNECTOR,
    consentVersion: connector.consentedAt ? 1 : null,
    ...connector,
    text: { ...NO_DOCUMENT_TEXT, ...connector.text },
    cards: { ...NO_CARD_PACK, ...connector.cards },
  };
  values.sync = { ...SYNC_DEFAULTS, ...(values.sync as Partial<SyncValues>) };
  values.relay = { ...RELAY_DEFAULTS, ...(values.relay as Partial<SyncValues>) };
  values.mirror = { ...NO_MIRROR, ...(values.mirror as Partial<MirrorValues>) };
  values.mensa = storedMensa(values.mensa as Partial<MensaValues>);
  let deviceId = parseJson<string | null>(stored.get("deviceId") ?? null, null);
  if (!deviceId) {
    deviceId = newDeviceId();
    // Before the id, which makes the install a known one: a start cut short in between must not forget it.
    values.earlierSecrets = true;
    await saveDeviceValue(db, "earlierSecrets", true);
    await saveDeviceValue(db, "deviceId", deviceId);
    // Made in this launch, so in this container: nothing of it can be in another one's files.
    values.unmarkedId = deviceId;
    await saveDeviceValue(db, "unmarkedId", deviceId);
  }
  return { ...(values as Omit<DeviceValues, "deviceId">), deviceId };
}

/** One value as stored now, or `fallback`: for a transaction that must not write back a copy in memory another write left behind. */
export async function loadDeviceValue<K extends keyof DeviceValues>(
  db: Db,
  key: K,
  fallback: DeviceValues[K],
): Promise<DeviceValues[K]> {
  const row = await db.get<{ value: string }>("SELECT value FROM device_value WHERE key = ?", [key]);
  return row ? parseJson(row.value, fallback) : fallback;
}

export async function saveDeviceValue<K extends keyof DeviceValues>(
  db: Db,
  key: K,
  value: DeviceValues[K],
): Promise<void> {
  await db.run("INSERT OR REPLACE INTO device_value (key, value) VALUES (?, ?)", [key, JSON.stringify(value)]);
}

/** Several values, in the caller's transaction when they belong with other rows (a kill keeps all of them or none). */
export async function saveDeviceValues(db: Db, values: Partial<DeviceValues>): Promise<void> {
  for (const [key, value] of Object.entries(values)) {
    await db.run("INSERT OR REPLACE INTO device_value (key, value) VALUES (?, ?)", [key, JSON.stringify(value)]);
  }
}

/**
 * Back to the first start: everything but the appearance and the colour set, which describe the device, not the student, and
 * the schema floor and `unmarkedId`, which describe the database and its container. A key no value names any more (the dark
 * palette's "darkVariant", from when Warm and Grau were a choice) is never read and goes with the reset. The device takes
 * `deviceId`, a new id: its folders still hold what the emptied database held, and it reads them back as another device's,
 * never writes over them. Each sync switch is the student's choice for this
 * device and stays; the marks beside it describe the emptied database and go, so the next sync reads every file again.
 */
export async function resetDeviceValues(db: Db, deviceId: string): Promise<void> {
  const on = (await loadDeviceValue(db, "sync", SYNC_DEFAULTS)).on !== false;
  const relay = await loadDeviceValue(db, "relay", RELAY_DEFAULTS);
  const old = await loadDeviceValue<"deviceId">(db, "deviceId", "");
  const unmarked = await loadDeviceValue(db, "unmarkedId", null);
  await db.run("DELETE FROM device_value WHERE key NOT IN ('appearance', 'colourSet', 'unmarkedId', ?)", [
    SCHEMA_FLOOR_KEY,
  ]);
  await saveDeviceValue(db, "deviceId", deviceId);
  if (unmarked !== null && unmarked === old) await saveDeviceValue(db, "unmarkedId", deviceId);
  if (!on) await saveDeviceValue(db, "sync", { ...SYNC_DEFAULTS, on });
  // The relay's space stays this device's (its key is in the Keychain), and so does the consent it was set up with.
  if (relay.on === true)
    await saveDeviceValue(db, "relay", {
      ...RELAY_DEFAULTS,
      on: true,
      consent: relay.consent ?? null,
      devices: relay.devices ?? null,
      open: relay.open ?? null,
    });
}
