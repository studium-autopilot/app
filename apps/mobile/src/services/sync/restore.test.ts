/**
 * A database restored from a backup keeps its device id (docs/sync.md › First start, demo, signing out): its ratings and the old
 * device's under that id stay apart by their tags, and each device reads its own folder like any other.
 */
import { copyFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import type { Clock } from "@studium-autopilot/core";
import { allEvents } from "../../data/learningRepo";
import { addDeck, addNote } from "../cardActions";
import { rateCard } from "../learningLog";
import type { Runtime } from "../runtime";
import { createTestEnvironment } from "../testing/nodeDeps";
import { memoryCloud } from "./memoryCloud";
import { runSync } from "./runSync";
import { closeRuntime, raceDevice } from "./testing/hookedRuntime";

const T0 = Date.UTC(2026, 10, 16, 13, 0);
const MIN = 60_000;

const runtimes: Runtime[] = [];
afterEach(async () => {
  for (const rt of runtimes.splice(0)) await closeRuntime(rt);
});

/** When each rating a device holds was made. */
const rated = async (rt: Runtime) =>
  (await allEvents(rt.db)).flatMap((event) => (event.kind === "rate" ? [event.t] : [])).sort((a, b) => a - b);

/** A phone with one card that synced, its database backed up, then a rating on it after the backup, synced. */
async function backedUp(clock: Clock & { at(t: number): void }) {
  const cloud = memoryCloud();
  const env = createTestEnvironment();
  const phone = await raceDevice(11, clock, env);
  const deck = await addDeck(phone.rt, { title: "Makro", moduleCode: null });
  await addNote(phone.rt, deck, { kind: "basic", front: "BIP", back: "?" });
  await runSync(phone.rt, cloud.backend());
  const card = phone.rt.learning.notes[0]?.id ?? "";
  await closeRuntime(phone.rt);
  const backup = join(env.root, "backup.db");
  copyFileSync(env.dbPath, backup);
  clock.at(T0 + MIN);
  const later = await raceDevice(11, clock, env);
  await rateCard(later.rt, card, 3, 4000);
  await runSync(later.rt, cloud.backend());
  await closeRuntime(later.rt);
  return { cloud, env, card, backup };
}

function testClock(): Clock & { at(t: number): void } {
  let now = T0;
  return { now: () => now, at: (t) => void (now = t) };
}

describe("a device restored from a backup", () => {
  it("keeps its ratings and the old phone's after the backup, on both, when restored onto a new phone", async () => {
    const clock = testClock();
    const { cloud, env, card, backup } = await backedUp(clock);
    // The new phone (its own random source), restored from the backup, rates before the old phone's month file has come down.
    const newEnv = createTestEnvironment();
    copyFileSync(backup, newEnv.dbPath);
    clock.at(T0 + 60 * MIN);
    const restored = (await raceDevice(37, clock, newEnv)).rt;
    runtimes.push(restored);
    let reachable = false;
    const backend = cloud.backend({ pending: (file) => !reachable && file.name.startsWith("learning-") });
    await runSync(restored, backend);
    await rateCard(restored, card, 1, 4000);
    reachable = true;
    await runSync(restored, backend);
    clock.at(T0 + 61 * MIN);
    const old = (await raceDevice(13, clock, env)).rt;
    runtimes.push(old);
    await runSync(old, cloud.backend());
    expect([await rated(restored), await rated(old)]).toEqual([
      [T0 + MIN, T0 + 60 * MIN],
      [T0 + MIN, T0 + 60 * MIN],
    ]);
  });

  it("never writes over an own file its listing doesn't show: what the old phone wrote after the backup reaches every device", async () => {
    const clock = testClock();
    const cloud = memoryCloud();
    const env = createTestEnvironment();
    const phone = await raceDevice(11, clock, env);
    const deck = await addDeck(phone.rt, { title: "Makro", moduleCode: null });
    await addNote(phone.rt, deck, { kind: "basic", front: "BIP", back: "?" });
    const card = phone.rt.learning.notes[0]?.id ?? "";
    // A rating before the backup: the backup remembers writing this month's file and the state file, and reading them back, as
    // every next sync does.
    await rateCard(phone.rt, card, 3, 4000);
    await runSync(phone.rt, cloud.backend());
    await runSync(phone.rt, cloud.backend());
    const me = phone.rt.device.deviceId;
    await closeRuntime(phone.rt);
    const backup = join(env.root, "backup.db");
    copyFileSync(env.dbPath, backup);
    // After the backup the old phone rates again and adds a deck, synced; then it is never opened again.
    clock.at(T0 + MIN);
    const later = await raceDevice(11, clock, env);
    await rateCard(later.rt, card, 3, 4000);
    await addDeck(later.rt, { title: "Mikro", moduleCode: null });
    await runSync(later.rt, cloud.backend());
    await closeRuntime(later.rt);
    const files = () =>
      [...cloud.files].filter(([path]) => path.startsWith(`${me}/`)).map(([path, file]) => [path, file.text]);
    const before = files();
    // Restored onto a new phone, whose first listings (the folder's, iCloud's own took too long) leave out its own files.
    const newEnv = createTestEnvironment();
    copyFileSync(backup, newEnv.dbPath);
    clock.at(T0 + 60 * MIN);
    const restored = (await raceDevice(37, clock, newEnv)).rt;
    runtimes.push(restored);
    let listed = false;
    const backend = cloud.backend({ unlisted: (file) => !listed && file.device === me });
    await runSync(restored, backend);
    await rateCard(restored, card, 1, 4000);
    await addDeck(restored, { title: "Statistik", moduleCode: null });
    await runSync(restored, backend);
    expect(files()).toEqual(before);
    listed = true;
    await runSync(restored, backend);
    await runSync(restored, backend);
    clock.at(T0 + 70 * MIN);
    const ipad = (await raceDevice(53, clock)).rt;
    runtimes.push(ipad);
    await runSync(ipad, cloud.backend());
    const minutes = async (rt: Runtime) => (await rated(rt)).map((t) => Math.round((t - T0) / MIN));
    const titles = (rt: Runtime) => rt.learning.decks.map((one) => one.title).sort();
    expect([await minutes(restored), titles(restored)]).toEqual([
      [0, 1, 60],
      ["Makro", "Mikro", "Statistik"],
    ]);
    expect([await minutes(ipad), titles(ipad)]).toEqual([
      [0, 1, 60],
      ["Makro", "Mikro", "Statistik"],
    ]);
  });

  it("takes the events of its own month file back as its own, so the file keeps them when it is written again", async () => {
    const clock = testClock();
    const { cloud, env, card, backup } = await backedUp(clock);
    // The same install with its database from before that rating.
    copyFileSync(backup, env.dbPath);
    clock.at(T0 + 10 * MIN);
    const again = (await raceDevice(11, clock, env)).rt;
    runtimes.push(again);
    await runSync(again, cloud.backend());
    await rateCard(again, card, 1, 4000);
    await runSync(again, cloud.backend());
    const month = cloud.files.get(`${again.device.deviceId}/learning-2026-11.jsonl`)?.text ?? "";
    expect(month.split("\n").filter((line) => line.includes('"kind":"rate"'))).toHaveLength(2);
  });
});
