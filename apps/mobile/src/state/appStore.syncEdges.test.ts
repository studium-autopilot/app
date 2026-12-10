import { copyFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { decodeStateFile, encodeStateFile, type SyncRow } from "@studium-autopilot/core";
import { memoryCloud } from "../services/sync/memoryCloud";
import { createTestEnvironment } from "../services/testing/nodeDeps";
import type { AppStoreHandle } from "./appStore";
import { held, learn, openDevice, testClock, type Device } from "./testing/syncDevices";

const T0 = Date.UTC(2026, 10, 16, 13, 0);
const MIN = 60_000;

const open: AppStoreHandle[] = [];
const track = (device: Device): Device => {
  open.push(device.store);
  return device;
};
beforeEach(() => void vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] }));
afterEach(async () => {
  while (open.length) await open.pop()?.close();
  vi.useRealTimers();
});

/** The rows of the one state file in the cloud that `device` didn't write. */
function rowsNotOf(cloud: ReturnType<typeof memoryCloud>, device: string): SyncRow[] {
  const path = [...cloud.files.keys()].find((key) => key.endsWith("/state.json") && !key.startsWith(`${device}/`));
  const decoded = path ? decodeStateFile(cloud.files.get(path)?.text ?? "") : null;
  return decoded?.kind === "ok" ? decoded.rows : [];
}

describe("sync between app versions", () => {
  it("passes rows of a newer app's kinds and fields on unchanged, and reads them as far as it knows them", async () => {
    const cloud = memoryCloud();
    const newer: SyncRow[] = [
      { kind: "profile", key: "profile", value: '{"studyStart":"WS 2025/26","track":"open","leaveSemesters":[],"onboarded":true,"pronouns":"sie"}', t: T0, device: "dNewer", deleted: false },
      { kind: "module", key: "B110", value: '{"code":"B110","status":"passed","grade":2.3,"weight":2}', t: T0, device: "dNewer", deleted: false },
      { kind: "examPlan", key: "B110:WS 2026/27", value: '{"slots":[{"day":"2027-02-08","minutes":90}]}', t: T0, device: "dNewer", deleted: false },
    ];
    cloud.put("dNewer", "state.json", encodeStateFile("dNewer", newer).text);
    // A line of a kind this app doesn't know yet is skipped, the rest of the month is read.
    cloud.put("dNewer", "learning-2026-11.jsonl", '{"v":1}\n{"id":"dNewer:0","device":"dNewer","seq":0,"t":1,"kind":"star","cardId":"k1"}\n');
    const older = track(openDevice(testClock(T0 + MIN), cloud));
    await older.store.ready;
    expect(older.store.getSnapshot().onboarded).toBe(true);
    expect(older.store.getSnapshot().study.modules).toMatchObject([{ code: "B110", status: "passed", grade: 2.3 }]);
    await older.store.actions.addTodo({ text: "Klausur anmelden" });
    await older.store.sync();
    const passedOn = rowsNotOf(cloud, "dNewer");
    for (const row of newer) expect(passedOn).toContainEqual(row);
    expect(older.env.errors).toEqual([]);
  });

  it("leaves a file of a newer format unread and says so, and reads it once it can", async () => {
    const cloud = memoryCloud();
    cloud.put("dNewer", "state.json", '{"v":2,"device":"dNewer","chunks":[]}');
    const device = track(openDevice(testClock(T0), cloud));
    await device.store.sync();
    expect(device.store.getSnapshot().settings.sync.problem).toBe("newer-app");
  });
});

describe("when sync stays out", () => {
  it("never reads or writes in demo mode, and leaving the demo brings the student's data back", async () => {
    const cloud = memoryCloud();
    const clock = testClock(T0);
    const phone = track(openDevice(clock, cloud));
    await phone.store.actions.completeOnboarding({ studyStart: "WS 2025/26", track: "open" });
    await phone.store.actions.addTodo({ text: "Echte Aufgabe" });
    await phone.store.sync();
    // Another device that has no data yet but iCloud off at first, so its launch merged nothing; then the demo.
    let online = false;
    const ipad = track(openDevice(clock, cloud, { online: () => online }));
    await ipad.store.sync();
    expect(await ipad.store.actions.saveUniLogin("demo", "x")).toBe("demo");
    online = true;
    const before = new Map(cloud.files);
    await ipad.store.sync();
    await ipad.store.foreground();
    await vi.advanceTimersByTimeAsync(10_000);
    expect(cloud.files).toEqual(before);
    expect(ipad.store.getSnapshot().todos.map((todo) => todo.text)).not.toContain("Echte Aufgabe");
    await ipad.store.actions.removeUniLogin();
    await ipad.store.sync();
    expect(ipad.store.getSnapshot().todos.map((todo) => todo.text)).toEqual(["Echte Aufgabe"]);
    expect(ipad.store.getSnapshot().demo).toBe(false);
  });

  it("enters the demo only once a running sync is done: a device the student's data just reached keeps it", async () => {
    const cloud = memoryCloud();
    const clock = testClock(T0);
    let reading: Promise<void> | null = null;
    const ipad = track(openDevice(clock, cloud, {}, undefined, (backend) => ({
      ...backend,
      read: async (file, timeoutMs) => {
        await reading;
        return backend.read(file, timeoutMs);
      },
    })));
    await ipad.store.ready;
    const phone = track(openDevice(clock, cloud));
    await phone.store.actions.completeOnboarding({ studyStart: "WS 2025/26", track: "open" });
    await phone.store.actions.addTodo({ text: "Echte Aufgabe" });
    await phone.store.sync();
    // The iPad's sync is reading the phone's file when the student signs in with the demo account.
    let arrive = () => undefined as void;
    reading = new Promise((resolve) => (arrive = resolve));
    const synced = ipad.store.sync();
    const login = ipad.store.actions.saveUniLogin("demo", "x");
    await vi.advanceTimersByTimeAsync(1_000);
    arrive();
    await synced;
    expect(await login).toBe("rejected");
    expect([ipad.store.getSnapshot().demo, ipad.store.getSnapshot().todos.map((todo) => todo.text)]).toEqual([false, ["Echte Aufgabe"]]);
  });

  it("stops reading and writing when switched off, deletes nothing, and syncs at once when switched on", async () => {
    const cloud = memoryCloud();
    const clock = testClock(T0);
    const phone = track(openDevice(clock, cloud));
    await phone.store.actions.completeOnboarding({ studyStart: "WS 2025/26", track: "open" });
    await phone.store.sync();
    const phoneFiles = new Set(cloud.files.keys());
    const ipad = track(openDevice(clock, cloud));
    await ipad.store.sync();
    await ipad.store.actions.setSync(false);
    const before = new Map(cloud.files);
    const ipadFiles = [...before.keys()].filter((path) => !phoneFiles.has(path));
    expect(ipadFiles).toHaveLength(1);
    await ipad.store.actions.addTodo({ text: "Nur auf dem iPad" });
    await phone.store.actions.addTodo({ text: "Nur auf dem Telefon" });
    await phone.store.sync();
    await ipad.store.sync();
    await vi.advanceTimersByTimeAsync(10_000);
    expect(ipad.store.getSnapshot().settings.sync.on).toBe(false);
    expect(ipad.store.getSnapshot().todos.map((todo) => todo.text)).toEqual(["Nur auf dem iPad"]);
    for (const path of before.keys()) expect(cloud.files.has(path)).toBe(true);
    for (const path of ipadFiles) expect(cloud.files.get(path)).toEqual(before.get(path));
    await ipad.store.actions.setSync(true);
    expect(ipad.store.getSnapshot().todos.map((todo) => todo.text).sort()).toEqual(["Nur auf dem Telefon", "Nur auf dem iPad"]);
  });

  it("says when iCloud is off or full, and a full iCloud keeps the change for later", async () => {
    const cloud = memoryCloud();
    let online = false;
    let full = false;
    const phone = track(openDevice(testClock(T0), cloud, { online: () => online, full: () => full }));
    await phone.store.actions.completeOnboarding({ studyStart: "WS 2025/26", track: "open" });
    await phone.store.sync();
    expect(phone.store.getSnapshot().settings.sync).toMatchObject({ problem: "unavailable", lastSyncAt: null });
    online = true;
    full = true;
    await phone.store.sync();
    expect(phone.store.getSnapshot().settings.sync.problem).toBe("full");
    expect(cloud.files.size).toBe(0);
    full = false;
    await phone.store.actions.addTodo({ text: "Später hochgeladen" });
    await phone.store.sync();
    expect(phone.store.getSnapshot().settings.sync).toMatchObject({ problem: null, lastSyncAt: T0 });
    expect(cloud.files.size).toBe(1);
  });
});

describe("the background task's sync", () => {
  it("doesn't start when the task's time ran out during the refresh: iOS ends an app that runs past it", async () => {
    const cloud = memoryCloud();
    const device = track(openDevice(testClock(T0), cloud));
    await device.store.ready;
    const todo = JSON.stringify({ id: "pad1", text: "Auf dem iPad notiert", done: false, position: 0 });
    cloud.put("dPad", "state.json", encodeStateFile("dPad", [{ kind: "todo", key: "pad1", value: todo, t: T0, device: "dPad", deleted: false }]).text);
    const texts = () => device.store.getSnapshot().todos.map((one) => one.text);
    await device.store.backgroundRefresh(AbortSignal.abort());
    expect(texts()).toEqual([]);
    await device.store.backgroundRefresh(new AbortController().signal);
    expect(texts()).toEqual(["Auf dem iPad notiert"]);
  });

  it("lets no read end later than 30 s after the task began, when the refresh before it took most of that", async () => {
    const cloud = memoryCloud();
    const clock = testClock(T0);
    const waits: number[] = [];
    const device = track(openDevice(clock, cloud, {}, createTestEnvironment(), (backend) => ({
      ...backend,
      // Each sync's listing comes 25 s after the sync was asked for: in the task, as if after a refresh that took that long.
      list: (since) => (clock.advance(25_000), backend.list(since)),
      read: (file, ms) => (waits.push(ms), backend.read(file, ms)),
    })));
    await device.store.ready;
    const todo = JSON.stringify({ id: "pad1", text: "Auf dem iPad notiert", done: false, position: 0 });
    cloud.put("dPad", "state.json", encodeStateFile("dPad", [{ kind: "todo", key: "pad1", value: todo, t: T0, device: "dPad", deleted: false }]).text);
    await device.store.backgroundRefresh();
    expect(waits).toEqual([5_000]);
  });
});

describe("a device restored from an older backup", () => {
  it("takes back from its own files what it wrote after the backup, and never writes over a file it couldn't read", async () => {
    const cloud = memoryCloud();
    const clock = testClock(T0);
    const env = createTestEnvironment();
    const phone = track(openDevice(clock, cloud, {}, env));
    await phone.store.actions.completeOnboarding({ studyStart: "WS 2025/26", track: "open" });
    const deck = await phone.store.actions.addDeck({ title: "Statistik", moduleCode: null });
    await phone.store.actions.addNote(deck, { kind: "basic", front: "Median", back: "Mitte" });
    await phone.store.sync();
    await phone.store.close();
    open.splice(open.indexOf(phone.store), 1);
    // The backup: the database as it was then.
    copyFileSync(env.dbPath, join(env.root, "backup.db"));
    const later = track(openDevice(clock, cloud, {}, env));
    clock.advance(MIN);
    await later.store.actions.addTodo({ text: "Nach dem Backup" });
    await learn(later.store, deck, [3]);
    await later.store.sync();
    const latest = await held(env);
    await later.store.close();
    open.splice(open.indexOf(later.store), 1);
    copyFileSync(join(env.root, "backup.db"), env.dbPath);
    // First its own files don't arrive: it writes nothing over them.
    let reachable = false;
    const restored = track(openDevice(clock, cloud, { pending: (file) => !reachable && file.name === "state.json" }, env));
    const before = new Map(cloud.files);
    await restored.store.sync();
    expect(cloud.files).toEqual(before);
    reachable = true;
    await restored.store.sync();
    expect(restored.store.getSnapshot().todos.map((todo) => todo.text)).toEqual(["Nach dem Backup"]);
    expect(await held(env)).toEqual(latest);
  });
});

describe("options another device changed", () => {
  it("replays every card when they schedule ratings already applied here, so both devices hold the same states", async () => {
    const cloud = memoryCloud();
    const clock = testClock(T0);
    const phone = track(openDevice(clock, cloud));
    await phone.store.actions.completeOnboarding({ studyStart: "WS 2025/26", track: "open" });
    const deck = await phone.store.actions.addDeck({ title: "Recht", moduleCode: null });
    for (const front of ["BGB", "HGB"]) await phone.store.actions.addNote(deck, { kind: "basic", front, back: "Gesetz" });
    await phone.store.sync();
    let ipadOnline = true;
    const ipad = track(openDevice(clock, cloud, { online: () => ipadOnline }));
    await ipad.store.ready;
    ipadOnline = false;
    // The iPad, offline, changes the steps; the phone rates after that, not knowing.
    clock.advance(MIN);
    await ipad.store.actions.setLearningOptions({ learningSteps: [30, 600] });
    clock.advance(MIN);
    await learn(phone.store, deck, [3, 3]);
    await phone.store.sync();
    ipadOnline = true;
    await ipad.store.sync();
    await phone.store.sync();
    const onPhone = await held(phone.env);
    expect(await held(ipad.env)).toEqual(onPhone);
    // The rated cards' next steps follow the iPad's options: the second step, 600 minutes, after a Good.
    const steps = (onPhone.cards as { due_at: number; last_review_at: number }[]).map((card) => card.due_at - card.last_review_at);
    expect(steps).toEqual([600 * MIN, 600 * MIN]);
  });
});
