/**
 * A database in another container takes a new device id at launch, before its first sync (docs/sync.md › A database in another
 * container): a restored one does, a fresh install doesn't, and a container whose marker can't be written renames its database
 * once, also when the id changed in between (a sync's rename, leaving the demo).
 */
import { copyFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { encodeStateFile, STATE_FILE, type Clock } from "@studium-autopilot/core";
import { loadDeviceValues } from "../../data/deviceRepo";
import { addDeck } from "../cardActions";
import { wipeAll } from "../reset";
import type { Runtime } from "../runtime";
import { createTestEnvironment, type TestEnvironment } from "../testing/nodeDeps";
import { memoryCloud } from "./memoryCloud";
import { runSync } from "./runSync";
import { adoptContainer } from "../documents";
import { closeRuntime, raceDevice } from "./testing/hookedRuntime";
import { container, copyDatabase, eraseContainer, launch, markerOf } from "./testing/launch";

const clock: Clock = { now: () => Date.UTC(2026, 11, 5, 9) };

const open: Runtime[] = [];
afterEach(async () => {
  for (const rt of open.splice(0)) await closeRuntime(rt);
});

async function started(env: TestEnvironment, seed = 11): Promise<Runtime> {
  const { rt } = await launch(seed, clock, env);
  open.push(rt);
  return rt;
}

async function closed(rt: Runtime): Promise<void> {
  open.splice(open.indexOf(rt), 1);
  await closeRuntime(rt);
}

/** A phone that synced through iCloud, closed: its container, its id and a backup of its database. */
async function syncedPhone(cloud = memoryCloud()) {
  const env = createTestEnvironment();
  const rt = await started(env);
  await addDeck(rt, { title: "Makro", moduleCode: null });
  await runSync(rt, cloud.backend());
  const id = rt.device.deviceId;
  await closed(rt);
  const backup = join(env.root, "backup.db");
  copyFileSync(env.dbPath, backup);
  return { env, id, backup, cloud };
}

describe("a database in another container", () => {
  it.each([false, true])(
    "made in this launch (a fresh install) keeps the id it was made with (the marker failing: %s)",
    async (failing) => {
      const env = createTestEnvironment();
      container(env).failing = failing;
      // The launch's two steps apart: the id the database was made with, then what adoptContainer leaves.
      const { rt } = await raceDevice(11, clock, env, { deviceMarker: markerOf(env) });
      open.push(rt);
      const made = rt.device.deviceId;
      await adoptContainer(rt);
      expect([rt.device.deviceId, (await loadDeviceValues(rt.db, () => "unused")).deviceId]).toEqual([made, made]);
      expect([container(env).marked, rt.device.unmarkedId]).toEqual(failing ? [false, made] : [true, null]);
      await closed(rt);
      expect((await started(env, 13)).device.deviceId).toBe(made);
    },
  );

  it("restored onto a new phone takes a new id before its first sync, and writes nothing into the old folder", async () => {
    const { id, backup, cloud } = await syncedPhone();
    const before = [...cloud.files].filter(([path]) => path.startsWith(`${id}/`));
    const rt = await started(copyDatabase(backup), 37);
    const renamed = rt.device.deviceId;
    expect(renamed).not.toBe(id);
    expect([rt.device.sync.wroteState, rt.device.sync.wroteMonths, rt.device.unmarkedId]).toEqual([null, {}, null]);
    expect((await loadDeviceValues(rt.db, () => "unused")).deviceId).toBe(renamed);
    await addDeck(rt, { title: "Mikro", moduleCode: null });
    // Even a listing that lacks the whole old folder: the new id's folder is written, the old one stays as it was.
    await runSync(rt, cloud.backend({ behind: (file) => file.device === id }));
    expect([...cloud.files].filter(([path]) => path.startsWith(`${id}/`))).toEqual(before);
    expect(cloud.files.has(`${renamed}/${STATE_FILE}`)).toBe(true);
    expect(rt.learning.decks.map((deck) => deck.title).sort()).toEqual(["Makro", "Mikro"]);
  });

  it("restored onto the same phone, erased, takes a new id; the next launches keep it", async () => {
    const { env, id, backup } = await syncedPhone();
    eraseContainer(env);
    copyFileSync(backup, env.dbPath);
    const rt = await started(env);
    const renamed = rt.device.deviceId;
    expect(renamed).not.toBe(id);
    await closed(rt);
    expect((await started(env)).device.deviceId).toBe(renamed);
  });

  it("whose marker can't be written takes a new id once, however often it launches, and none once the marker is written", async () => {
    const { id, backup } = await syncedPhone();
    const env = copyDatabase(backup);
    container(env).failing = true;
    const ids: string[] = [];
    for (let launches = 0; launches < 3; launches++) {
      const rt = await started(env, 37 + launches);
      ids.push(rt.device.deviceId);
      await closed(rt);
    }
    expect(new Set(ids).size).toBe(1);
    expect(ids[0]).not.toBe(id);
    expect(container(env).tries).toBe(3);
    container(env).failing = false;
    const rt = await started(env, 41);
    expect([rt.device.deviceId, rt.device.unmarkedId, container(env).marked]).toEqual([ids[0], null, true]);
  });

  it("keeps the id a sync's rename or leaving the demo gave it while its marker can't be written", async () => {
    const { id, backup, cloud } = await syncedPhone();
    const env = copyDatabase(backup);
    container(env).failing = true;
    const rt = await started(env, 37);
    await addDeck(rt, { title: "Mikro", moduleCode: null });
    await runSync(rt, cloud.backend());
    // Another device writes this folder under the same id: the next sync renames.
    cloud.put(rt.device.deviceId, STATE_FILE, encodeStateFile(rt.device.deviceId, []).text);
    const before = rt.device.deviceId;
    await runSync(rt, cloud.backend());
    const bySync = rt.device.deviceId;
    expect(bySync).not.toBe(before);
    await closed(rt);
    const again = await started(env, 41);
    expect(again.device.deviceId).toBe(bySync);
    await wipeAll(again);
    const byWipe = again.device.deviceId;
    expect(new Set([id, before, bySync, byWipe]).size).toBe(4);
    await closed(again);
    expect((await started(env, 43)).device.deviceId).toBe(byWipe);
  });

  it("renamed by a sync where its marker is written keeps no unmarked id, so a backup made after it restores under a new id", async () => {
    const cloud = memoryCloud();
    const env = createTestEnvironment();
    const rt = await started(env);
    expect(container(env).marked).toBe(true);
    await addDeck(rt, { title: "Makro", moduleCode: null });
    await runSync(rt, cloud.backend());
    // Another device writes this folder under the same id: the next sync renames.
    cloud.put(rt.device.deviceId, STATE_FILE, encodeStateFile(rt.device.deviceId, []).text);
    const before = rt.device.deviceId;
    await runSync(rt, cloud.backend());
    const renamed = rt.device.deviceId;
    expect(renamed).not.toBe(before);
    expect([rt.device.unmarkedId, (await loadDeviceValues(rt.db, () => "unused")).unmarkedId]).toEqual([null, null]);
    await closed(rt);
    const backup = join(env.root, "backup.db");
    copyFileSync(env.dbPath, backup);
    expect((await started(copyDatabase(backup), 37)).device.deviceId).not.toBe(renamed);
  });

  it("of an install updated from an app that kept no unmarked id renames only where its marker is missing", async () => {
    const env = createTestEnvironment();
    const rt = await started(env);
    const id = rt.device.deviceId;
    await rt.db.run("DELETE FROM device_value WHERE key = 'unmarkedId'");
    await closed(rt);
    expect((await started(env)).device.deviceId).toBe(id);
    eraseContainer(env);
    expect((await started(env, 13)).device.deviceId).not.toBe(id);
  });
});
