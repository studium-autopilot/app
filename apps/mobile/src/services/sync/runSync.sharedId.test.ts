/**
 * Two iPhones with one device id (docs/sync.md › One id on two devices): a transfer from iPhone to iPhone carries the app's
 * container, so the database with its device id and its learning log. Every event id carries a tag of its own (core `eventId`),
 * so the two never give two ratings one id: every device takes the union of both logs, whichever version of a file iCloud keeps.
 */
import { copyFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";
import { decodeEventFile, encodeEventFile, STATE_FILE, type Clock } from "@studium-autopilot/core";
import { loadDeviceValue, SYNC_DEFAULTS } from "../../data/deviceRepo";
import { allEvents } from "../../data/learningRepo";
import { allRows } from "../../data/userRows";
import { syncedTx } from "../../data/testing/syncedTx";
import { addDeck, addNote } from "../cardActions";
import { rateCard, undoRating } from "../learningLog";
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

/** Every rating a device's log holds, as what was rated when: a rating held twice shows twice. */
const ratings = async (rt: Runtime) =>
  (await allEvents(rt.db))
    .flatMap((event) => (event.kind === "rate" ? [`${event.cardId}@${event.t}:${event.rating}`] : []))
    .sort();

/** An iPhone with two cards that synced once, and its database moved to a second iPhone: both open with one id. */
async function transfer(start: number) {
  let now = start;
  const clock: Clock = { now: () => now };
  const cloud = memoryCloud();
  const oldEnv = createTestEnvironment();
  const old = await raceDevice(11, clock, oldEnv);
  const deck = await addDeck(old.rt, { title: "Makro", moduleCode: null });
  await addNote(old.rt, deck, { kind: "basic", front: "BIP", back: "?" });
  await addNote(old.rt, deck, { kind: "basic", front: "CPI", back: "?" });
  await runSync(old.rt, cloud.backend());
  const [cardA, cardB] = old.rt.learning.notes.map((note) => note.id) as [string, string];
  await closeRuntime(old.rt);
  const newEnv = createTestEnvironment();
  copyFileSync(oldEnv.dbPath, newEnv.dbPath);
  now += MIN;
  const phoneOld = (await raceDevice(13, clock, oldEnv)).rt;
  const phoneNew = (await raceDevice(37, clock, newEnv)).rt;
  runtimes.push(phoneOld, phoneNew);
  expect(phoneNew.device.deviceId).toBe(phoneOld.device.deviceId);
  return { clock, cloud, cardA, cardB, phoneOld, phoneNew, at: (t: number) => void (now = t), now: () => now };
}

type Transfer = Awaited<ReturnType<typeof transfer>>;

/** Both iPhones sync in turn, a minute apart; then a new iPad syncs once. Returns every device's ratings and the iPad. */
async function syncAll(d: Transfer, rounds: number) {
  for (let round = 0; round < rounds; round++) {
    d.at(d.now() + MIN);
    await runSync(d.phoneOld, d.cloud.backend());
    d.at(d.now() + MIN);
    await runSync(d.phoneNew, d.cloud.backend());
  }
  const ipad = (await raceDevice(53, d.clock, createTestEnvironment())).rt;
  runtimes.push(ipad);
  await runSync(ipad, d.cloud.backend());
  return { held: [await ratings(d.phoneOld), await ratings(d.phoneNew), await ratings(ipad)], ipad };
}

describe("two iPhones with one device id, after a transfer that carried the container", () => {
  it("keeps every rating of both once, on both and on the iPad", async () => {
    const d = await transfer(T0);
    // Both rate between syncs, each as the log's next number.
    await rateCard(d.phoneOld, d.cardA, 3, 4000);
    d.at(d.now() + 1000);
    await rateCard(d.phoneNew, d.cardB, 1, 4000);
    const { held } = await syncAll(d, 4);
    expect(held.map((one) => one.length)).toEqual([2, 2, 2]);
    expect(new Set(held.map((one) => one.join()))).toHaveProperty("size", 1);
  });

  it("keeps both ratings when one iPhone took a new id over the state file before the other rated with the same number", async () => {
    const d = await transfer(T0);
    await rateCard(d.phoneOld, d.cardA, 3, 4000);
    // The other adds a deck and syncs: a new state file in the shared folder, no new rating yet.
    d.at(d.now() + MIN);
    await addDeck(d.phoneNew, { title: "Mikro", moduleCode: null });
    await runSync(d.phoneNew, d.cloud.backend());
    // The first reads that state file, which it didn't write: it takes a new id.
    d.at(d.now() + MIN);
    await runSync(d.phoneOld, d.cloud.backend());
    expect(d.phoneOld.device.deviceId).not.toBe(d.phoneNew.device.deviceId);
    d.at(d.now() + MIN);
    await runSync(d.phoneOld, d.cloud.backend());
    // Only now does the other rate, as the same number of the old id the first one's rating has.
    d.at(d.now() + MIN);
    await rateCard(d.phoneNew, d.cardB, 1, 4000);
    const { held } = await syncAll(d, 4);
    expect(held.map((one) => one.length)).toEqual([2, 2, 2]);
    expect(new Set(held.map((one) => one.join()))).toHaveProperty("size", 1);
  });

  it.each([
    [
      "the old iPhone rates on into the next month",
      [
        ["old", "A", 4],
        ["old", "B", 2],
      ],
    ],
    [
      "both rate again in the next month, the old iPhone later",
      [
        ["new", "A", 2],
        ["old", "B", 4],
      ],
    ],
  ] as const)("keeps every rating once when %s", async (_, december) => {
    // 30 Nov, 22:00 Berlin: both rate once, one month file for both.
    const d = await transfer(Date.UTC(2026, 10, 30, 21, 0));
    await rateCard(d.phoneOld, d.cardA, 3, 4000);
    d.at(d.now() + 1000);
    await rateCard(d.phoneNew, d.cardB, 1, 4000);
    // 1 Dec: two more, offline.
    d.at(Date.UTC(2026, 11, 1, 9, 0));
    for (const [phone, card, rating] of december) {
      await rateCard(phone === "old" ? d.phoneOld : d.phoneNew, card === "A" ? d.cardA : d.cardB, rating, 3000);
      d.at(d.now() + 1000);
    }
    const { held } = await syncAll(d, 5);
    expect(held.map((one) => one.length)).toEqual([4, 4, 4]);
    expect(new Set(held.map((one) => one.join()))).toHaveProperty("size", 1);
  });

  it("takes back the rating its own undo names on every device, not the other iPhone's of the same number", async () => {
    const d = await transfer(T0);
    const mine = await rateCard(d.phoneOld, d.cardA, 3, 4000);
    await undoRating(d.phoneOld, mine.eventId, d.cardA);
    d.at(d.now() + 1000);
    await rateCard(d.phoneNew, d.cardB, 1, 4000);
    const { ipad } = await syncAll(d, 4);
    for (const rt of [d.phoneOld, d.phoneNew, ipad]) {
      const events = await allEvents(rt.db);
      const undo = events.find((event) => event.kind === "undo");
      const target = events.filter((event) => event.id === (undo?.kind === "undo" ? undo.target : null));
      expect(target.map((event) => (event.kind === "rate" ? event.cardId : null))).toEqual([d.cardA]);
      expect(rt.learning.reviews.map((review) => review.cardId)).toEqual([d.cardB]);
    }
  });

  it("writes its month file again when the version in iCloud lost one of its ratings to the other iPhone's write", async () => {
    const d = await transfer(T0);
    const id = d.phoneOld.device.deviceId;
    await rateCard(d.phoneOld, d.cardA, 3, 4000);
    await runSync(d.phoneOld, d.cloud.backend());
    const month = [...d.cloud.files.keys()].find((path) => path.startsWith(`${id}/learning-`))!;
    const name = month.slice(id.length + 1);
    // The other iPhone, which hadn't read it, wrote its version of the month over it: without that rating.
    const eventsOf = (text: string) => {
      const decoded = decodeEventFile(text);
      return decoded.kind === "ok" ? decoded.events : [];
    };
    const written = eventsOf(d.cloud.files.get(month)!.text);
    d.cloud.put(id, name, encodeEventFile(written.filter((event) => event.kind !== "rate")));
    d.at(d.now() + MIN);
    await runSync(d.phoneOld, d.cloud.backend());
    const back = eventsOf(d.cloud.files.get(month)!.text);
    expect(back.filter((event) => event.kind === "rate").map((event) => event.cardId)).toEqual([d.cardA]);
  });

  it("takes a new id and writes nothing in that sync when its own state file holds what it never wrote, and keeps it", async () => {
    let now = T0;
    const cloud = memoryCloud();
    const phone = await raceDevice(11, { now: () => now });
    const deck = await addDeck(phone.rt, { title: "Makro", moduleCode: null });
    await runSync(phone.rt, cloud.backend());
    const oldId = phone.rt.device.deviceId;
    // The other iPhone with this id wrote the folder since.
    const foreign = JSON.stringify({
      v: 1,
      device: oldId,
      rows: [["deck", deck, now + 1, oldId, false, '{"title":"Mikro"}']],
    });
    cloud.put(oldId, STATE_FILE, foreign);
    now += MIN;
    await runSync(phone.rt, cloud.backend());
    expect(phone.rt.device.deviceId).not.toBe(oldId);
    // Stored with the new id: what the old one wrote is no mark of the new folder's, also after a restart.
    const stored = await loadDeviceValue(phone.rt.db, "sync", SYNC_DEFAULTS);
    expect([stored.wroteState, stored.writingState, stored.wroteMonths]).toEqual([null, null, {}]);
    expect(cloud.files.get(`${oldId}/${STATE_FILE}`)?.text).toBe(foreign);
    expect([...cloud.files.keys()].some((path) => path.startsWith(`${phone.rt.device.deviceId}/`))).toBe(false);
    now += MIN;
    await runSync(phone.rt, cloud.backend());
    expect(cloud.files.has(`${phone.rt.device.deviceId}/${STATE_FILE}`)).toBe(true);
    // The app restarts with the new id.
    const renamed = phone.rt.device.deviceId;
    await closeRuntime(phone.rt);
    const again = (await raceDevice(11, { now: () => now }, phone.env)).rt;
    runtimes.push(again);
    expect([again.device.deviceId, again.stamper.next(syncedTx(again.db)).by]).toEqual([renamed, renamed]);
  });

  it("stores the new id without the old one's marks in the merge itself, so a sync killed right after it keeps them apart", async () => {
    let now = T0;
    const cloud = memoryCloud();
    const phone = await raceDevice(11, { now: () => now });
    runtimes.push(phone.rt);
    const deck = await addDeck(phone.rt, { title: "Makro", moduleCode: null });
    await runSync(phone.rt, cloud.backend());
    const oldId = phone.rt.device.deviceId;
    const rows = [
      ["deck", deck, now + 1, oldId, 0, { title: "Mikro" }],
      ["documentSeen", "1001", now + 1, oldId, 0, { seenAt: 1, seenSha: "a" }],
    ];
    cloud.put(oldId, STATE_FILE, JSON.stringify({ v: 1, device: oldId, rows }));
    now += MIN;
    // The merge committed; the app is killed while it takes in the acknowledgments, before the sync stores its marks.
    vi.spyOn(phone.rt.documentStore, "applySeen").mockRejectedValue(new Error("killed"));
    await expect(runSync(phone.rt, cloud.backend())).rejects.toThrow("killed");
    const stored = await loadDeviceValue(phone.rt.db, "sync", SYNC_DEFAULTS);
    const id = await loadDeviceValue(phone.rt.db, "deviceId", "");
    expect([id === oldId, stored.wroteState, stored.writingState, stored.wroteMonths]).toEqual([false, null, null, {}]);
  });

  it("writes under the new id at once, before a restart: the next row and rating carry it, also when the sync brought nothing new", async () => {
    let now = T0;
    const cloud = memoryCloud();
    const phone = await raceDevice(11, { now: () => now });
    runtimes.push(phone.rt);
    const deck = await addDeck(phone.rt, { title: "Makro", moduleCode: null });
    await addNote(phone.rt, deck, { kind: "basic", front: "BIP", back: "?" });
    await runSync(phone.rt, cloud.backend());
    const oldId = phone.rt.device.deviceId;
    // The other iPhone with this id wrote the folder since, with nothing this one doesn't have.
    cloud.put(oldId, STATE_FILE, JSON.stringify({ v: 1, device: oldId, rows: [] }));
    now += MIN;
    await runSync(phone.rt, cloud.backend());
    const renamed = phone.rt.device.deviceId;
    expect(renamed).not.toBe(oldId);
    now += MIN;
    const next = await addDeck(phone.rt, { title: "Mikro", moduleCode: null });
    await rateCard(phone.rt, phone.rt.learning.notes[0]?.id ?? "", 3, 4000);
    const row = (await allRows(phone.rt.db)).find((one) => one.key === next);
    const rating = (await allEvents(phone.rt.db)).find((event) => event.kind === "rate");
    expect([row?.device, rating?.device]).toEqual([renamed, renamed]);
  });

  it("keeps its id when the app was killed after writing its state file but before keeping its hash", async () => {
    let now = T0;
    const cloud = memoryCloud();
    const phone = await raceDevice(11, { now: () => now });
    await addDeck(phone.rt, { title: "Makro", moduleCode: null });
    await runSync(phone.rt, cloud.backend());
    const id = phone.rt.device.deviceId;
    // Another deck; the app is killed right after its state file was written, before the sync kept the file's hash.
    await addDeck(phone.rt, { title: "Mikro", moduleCode: null });
    const base = cloud.backend();
    const killed = {
      ...base,
      write: async (device: string, name: string, text: string) => (
        await base.write(device, name, text),
        Promise.reject(new Error("killed"))
      ),
    };
    await expect(runSync(phone.rt, killed)).rejects.toThrow("killed");
    await closeRuntime(phone.rt);
    now += MIN;
    const again = (await raceDevice(11, { now: () => now }, phone.env)).rt;
    runtimes.push(again);
    await runSync(again, cloud.backend());
    expect(again.device.deviceId).toBe(id);
  });
});
