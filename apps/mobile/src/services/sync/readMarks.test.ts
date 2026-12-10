import { afterEach, describe, expect, it, vi } from "vitest";
import { encodeEventFile, encodeStateFile, eventFileName, STATE_FILE, type Clock, type LearningEvent, type SyncRow } from "@studium-autopilot/core";
import type * as Core from "@studium-autopilot/core";
import { loadDeviceValue, SYNC_DEFAULTS } from "../../data/deviceRepo";
import { allEvents } from "../../data/learningRepo";
import { cardAction } from "../learningLog";
import type { Runtime } from "../runtime";
import * as study from "../studyActions";
import { memoryCloud, type MemoryCloud } from "./memoryCloud";
import { runSync } from "./runSync";
import { closeRuntime, raceDevice } from "./testing/hookedRuntime";

/**
 * The app before an update: it doesn't know the event kind `bury` and skips such a line, as this app skips one it doesn't know;
 * `counts` false, it drops the line without counting it (a bug the update fixes, raising `format`).
 */
const older = vi.hoisted(() => ({ on: false, counts: true, format: 1 }));
vi.mock("@studium-autopilot/core", async (importOriginal) => {
  const actual = await importOriginal<typeof Core>();
  return {
    ...actual,
    get SYNC_FORMAT() {
      return older.format;
    },
    decodeEventFile(text: string) {
      const decoded = actual.decodeEventFile(text);
      if (!older.on || decoded.kind !== "ok") return decoded;
      const known = decoded.events.filter((event) => event.kind !== "bury");
      return { ...decoded, events: known, skipped: decoded.skipped + (older.counts ? decoded.events.length - known.length : 0) };
    },
  };
});

const T0 = Date.UTC(2026, 10, 16, 13, 0);
const MIN = 60_000;
const clock: Clock = { now: () => T0 };
const MONTH = eventFileName("2026-11");
const rate: LearningEvent = { id: "dPad:0.abcdefgh", device: "dPad", seq: 0, t: T0 - 2 * MIN, kind: "rate", cardId: "k1", rating: 3, durationMs: 1000 };
const bury: LearningEvent = { id: "dPad:1.abcdefgi", device: "dPad", seq: 1, t: T0 - MIN, kind: "bury", cardId: "k1" };
const todo = (key: string): SyncRow => ({
  kind: "todo", key, value: JSON.stringify({ id: key, text: "Auf dem iPad notiert", done: false, position: 0 }), t: T0, device: "dPad", deleted: false,
});

const runtimes: Runtime[] = [];
afterEach(async () => {
  Object.assign(older, { on: false, counts: true, format: 1 });
  for (const rt of runtimes.splice(0)) await closeRuntime(rt);
});

async function device(seed: number): Promise<Runtime> {
  const { rt } = await raceDevice(seed, clock);
  runtimes.push(rt);
  return rt;
}

/** The cloud's backend for one device, counting each read by `device/name`. */
function counting(cloud: MemoryCloud) {
  const reads = new Map<string, number>();
  const base = cloud.backend();
  const backend: typeof base = {
    ...base,
    read: (file, ms) => {
      reads.set(`${file.device}/${file.name}`, (reads.get(`${file.device}/${file.name}`) ?? 0) + 1);
      return base.read(file, ms);
    },
  };
  return { reads, backend };
}

const eventIds = async (rt: Runtime) => (await allEvents(rt.db)).map((event) => event.id).sort();
const versionOf = (cloud: MemoryCloud, path: string) => String(cloud.files.get(path)?.version);

describe("a file this app read only in part", () => {
  it("is read again at every sync, so the update that knows the rest takes it in, though the month never changes again", async () => {
    const cloud = memoryCloud();
    const phone = await device(11);
    cloud.put("dPad", MONTH, encodeEventFile([rate, bury]));
    const { reads, backend } = counting(cloud);
    older.on = true;
    await runSync(phone, backend);
    expect(await eventIds(phone)).toEqual([rate.id]);
    expect(phone.device.sync.read[`dPad/${MONTH}`]).not.toBe(versionOf(cloud, `dPad/${MONTH}`));
    await runSync(phone, backend);
    expect(reads.get(`dPad/${MONTH}`)).toBe(2);
    // The update.
    older.on = false;
    await runSync(phone, backend);
    expect(await eventIds(phone)).toEqual([rate.id, bury.id]);
    // Read whole, it is marked: not read again until it changes.
    await runSync(phone, backend);
    expect(reads.get(`dPad/${MONTH}`)).toBe(3);
  });

  it("is a month file with a line of a kind only a newer app knows (the review's probe), and a state file with a row this app rejects", async () => {
    const cloud = memoryCloud();
    const phone = await device(11);
    const pause = { id: "dPad:2.abcdefgj", device: "dPad", seq: 2, t: T0 - MIN + 1, kind: "pause", cardId: "k1", until: T0 + 60 * MIN };
    cloud.put("dPad", MONTH, `${encodeEventFile([rate])}${JSON.stringify(pause)}\n`);
    const { text } = encodeStateFile("dPad", [todo("pad1")]);
    // A row whose stamp this app can't read, next to one it can.
    cloud.put("dPad", STATE_FILE, text.replace("\n]}", ',\n["todo","pad2",-1,"dPad",0,{}]\n]}'));
    const { reads, backend } = counting(cloud);
    await runSync(phone, backend);
    expect(await eventIds(phone)).toEqual([rate.id]);
    expect(phone.user.todos.map((one) => one.id)).toEqual(["pad1"]);
    await runSync(phone, backend);
    expect([reads.get(`dPad/${MONTH}`), reads.get(`dPad/${STATE_FILE}`)]).toEqual([2, 2]);
  });

  it("isn't a month file of a newer format: left unread for the update, and said so", async () => {
    const cloud = memoryCloud();
    const phone = await device(11);
    cloud.put("dPad", MONTH, `{"v":2}\n${JSON.stringify(rate)}\n`);
    await runSync(phone, cloud.backend());
    expect(await eventIds(phone)).toEqual([]);
    expect(phone.device.sync.read[`dPad/${MONTH}`]).toBeUndefined();
    expect(phone.device.sync.problem).toBe("newer-app");
  });
});

describe("an update that reads the files differently (core `SYNC_FORMAT`)", () => {
  it("reads every file again, also one the app before it read whole and marked", async () => {
    const cloud = memoryCloud();
    const phone = await device(11);
    cloud.put("dPad", MONTH, encodeEventFile([rate, bury]));
    const { reads, backend } = counting(cloud);
    Object.assign(older, { on: true, counts: false });
    await runSync(phone, backend);
    await runSync(phone, backend);
    expect([await eventIds(phone), reads.get(`dPad/${MONTH}`)]).toEqual([[rate.id], 1]);
    Object.assign(older, { on: false, format: 2 });
    await runSync(phone, backend);
    expect(await eventIds(phone)).toEqual([rate.id, bury.id]);
    expect(phone.device.sync.format).toBe(2);
    // Once: the marks it set are its own.
    await runSync(phone, backend);
    expect(reads.get(`dPad/${MONTH}`)).toBe(2);
  });
});

describe("another iCloud account", () => {
  it("drops the old account's marks for good before reading, so a first sync that can't read the own state file takes no new id", async () => {
    const first = memoryCloud("account-1");
    const second = memoryCloud("account-2");
    const phone = await device(11);
    await study.addTodo(phone, { text: "Klausur anmelden" });
    await runSync(phone, first.backend());
    const id = phone.device.deviceId;
    expect(phone.device.sync.wroteState).not.toBeNull();
    // This device wrote its folder in the second account long ago.
    second.put(id, STATE_FILE, encodeStateFile(id, [todo("pad1")]).text);
    await runSync(phone, second.backend({ pending: (file) => file.device === id }));
    const stored = await loadDeviceValue(phone.db, "sync", SYNC_DEFAULTS);
    expect([stored.account, stored.wroteState, stored.writingState, stored.wroteMonths]).toEqual(["account-2", null, null, {}]);
    await runSync(phone, second.backend());
    expect(phone.device.deviceId).toBe(id);
    expect(phone.user.todos.map((one) => one.text).sort()).toEqual(["Auf dem iPad notiert", "Klausur anmelden"]);
  });
});

describe("an unreadable file", () => {
  it("counts as read: another device's is read again once it changes", async () => {
    const cloud = memoryCloud();
    const phone = await device(11);
    cloud.put("dPad", STATE_FILE, '{"v":1,"device":"dPad","rows":[');
    cloud.put("dPad", MONTH, `${JSON.stringify(rate)}\n`);
    const { reads, backend } = counting(cloud);
    await runSync(phone, backend);
    await runSync(phone, backend);
    expect([reads.get(`dPad/${STATE_FILE}`), reads.get(`dPad/${MONTH}`)]).toEqual([1, 1]);
    cloud.put("dPad", STATE_FILE, encodeStateFile("dPad", [todo("pad1")]).text);
    await runSync(phone, backend);
    expect(phone.user.todos.map((one) => one.id)).toEqual(["pad1"]);
  });

  it("of this device's own month is written again with its events", async () => {
    const cloud = memoryCloud();
    const phone = await device(11);
    await cardAction(phone, "k1", "bury");
    await runSync(phone, cloud.backend());
    const path = `${phone.device.deviceId}/${MONTH}`;
    await runSync(phone, cloud.backend());
    cloud.put(phone.device.deviceId, MONTH, "damaged");
    await runSync(phone, cloud.backend());
    expect(cloud.files.get(path)?.text).toBe(encodeEventFile(await allEvents(phone.db)));
  });
});
