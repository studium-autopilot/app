import { afterEach, describe, expect, it } from "vitest";
import {
  encodeEventFile,
  encodeStateFile,
  publishedCalendar,
  STATE_FILE,
  type Clock,
  type SyncRow,
} from "@studium-autopilot/core";

import { openRuntime } from "../openRuntime";
import * as study from "../studyActions";
import type { Runtime } from "../runtime";
import { createTestEnvironment } from "../testing/nodeDeps";
import { memoryCloud } from "./memoryCloud";
import { runSync, setSync } from "./runSync";

const T0 = Date.UTC(2026, 10, 16, 13, 0);
const MIN = 60_000;
const clock: Clock = { now: () => T0 };

const runtimes: Runtime[] = [];
afterEach(async () => {
  for (const rt of runtimes.splice(0)) {
    await rt.docs.search.close();
    await rt.db.close();
  }
});

/** A device's runtime as the store opens it, with its own device id. */
async function device(seed: number): Promise<Runtime> {
  const env = createTestEnvironment();
  let state = seed;
  const rt = await openRuntime(
    { ...env.deps(clock), random: () => (state = (state * 48271) % 2147483647) / 2147483647 },
    publishedCalendar(),
    () => undefined,
  );
  runtimes.push(rt);
  return rt;
}

describe("a file listed without a version", () => {
  it("is read at every sync, so a change made while its bytes weren't on the device comes too", async () => {
    const cloud = memoryCloud();
    const phone = await device(11);
    const todo = (text: string, t: number): SyncRow => ({
      kind: "todo",
      key: "pad1",
      value: JSON.stringify({ id: "pad1", text, done: false, position: 0 }),
      t,
      device: "dPad",
      deleted: false,
    });
    const backend = cloud.backend({ versionless: (file) => file.device === "dPad" });
    cloud.put("dPad", STATE_FILE, encodeStateFile("dPad", [todo("Auf dem iPad notiert", T0)]).text);
    await runSync(phone, backend);
    cloud.put("dPad", STATE_FILE, encodeStateFile("dPad", [todo("Auf dem iPad geändert", T0 + MIN)]).text);
    await runSync(phone, backend);
    expect(phone.user.todos.map((one) => one.text)).toEqual(["Auf dem iPad geändert"]);
  });
});

describe("when a sync counts as complete (`lastSyncAt`)", () => {
  const padTodo = (): SyncRow => ({
    kind: "todo",
    key: "pad1",
    value: JSON.stringify({ id: "pad1", text: "Auf dem iPad notiert", done: false, position: 0 }),
    t: T0,
    device: "dPad",
    deleted: false,
  });

  it("not while another device's listed file didn't come, though this device's own were written", async () => {
    const cloud = memoryCloud();
    const phone = await device(11);
    await study.addTodo(phone, { text: "Heute notiert" });
    cloud.put("dPad", STATE_FILE, encodeStateFile("dPad", [padTodo()]).text);
    await runSync(phone, cloud.backend({ pending: (file) => file.device === "dPad" }));
    expect([cloud.files.has(`${phone.device.deviceId}/${STATE_FILE}`), phone.device.sync.lastSyncAt]).toEqual([
      true,
      null,
    ]);
    await runSync(phone, cloud.backend());
    expect(phone.device.sync.lastSyncAt).toBe(T0);
  });

  it("not while the listing wasn't complete (iCloud's own took too long), though every file it named was read and written", async () => {
    const cloud = memoryCloud();
    const phone = await device(11);
    await study.addTodo(phone, { text: "Heute notiert" });
    await runSync(phone, cloud.backend());
    await setSync(phone, "sync", { lastSyncAt: null });
    // Since, the iPad wrote its file, and the phone has a change of its own.
    cloud.put("dPad", STATE_FILE, encodeStateFile("dPad", [padTodo()]).text);
    await study.addTodo(phone, { text: "Noch eine" });
    await runSync(phone, cloud.backend({ unlisted: (file) => file.device === "dPad" }));
    const own = cloud.files.get(`${phone.device.deviceId}/${STATE_FILE}`)?.text ?? "";
    expect([own.includes("Noch eine"), phone.device.sync.lastSyncAt]).toEqual([true, null]);
    await runSync(phone, cloud.backend());
    expect(phone.device.sync.lastSyncAt).toBe(T0);
  });

  it("not while one of this device's own files wasn't written, though every file was read", async () => {
    const cloud = memoryCloud();
    const phone = await device(11);
    await study.addTodo(phone, { text: "Heute notiert" });
    cloud.put("dPad", STATE_FILE, encodeStateFile("dPad", [padTodo()]).text);
    await runSync(phone, { ...cloud.backend(), write: async () => ({ kind: "failed" as const }) });
    expect([phone.user.todos.length, phone.device.sync.lastSyncAt]).toEqual([2, null]);
    await runSync(phone, cloud.backend());
    expect(phone.device.sync.lastSyncAt).toBe(T0);
  });
});

describe("the device's one clock after a merge", () => {
  it("stamps a row written after another device's rating after it, also when that device's clock is ahead", async () => {
    const cloud = memoryCloud();
    const phone = await device(11);
    // The iPad's clock is five minutes ahead: its rating's time is later than anything the phone's clock gives yet.
    const rating = {
      id: "dPad:0.a1b2c3d4",
      device: "dPad",
      seq: 0,
      t: T0 + 5 * MIN,
      kind: "rate" as const,
      cardId: "k1",
      rating: 3 as const,
      durationMs: 4000,
    };
    cloud.put("dPad", "learning-2026-11.jsonl", encodeEventFile([rating]));
    await runSync(phone, cloud.backend());
    await study.addTodo(phone, { text: "Danach notiert" });
    const row = await phone.db.get<{ t: number }>("SELECT updated_at AS t FROM user_row WHERE kind = 'todo'");
    expect(row?.t).toBeGreaterThan(rating.t);
  });
});

describe("a sync with a time its reads end by (the background task)", () => {
  it("lets no read wait past it and starts none after it; the next sync reads what was left", async () => {
    const cloud = memoryCloud();
    const phone = await device(11);
    const row: SyncRow = {
      kind: "todo",
      key: "pad1",
      value: JSON.stringify({ id: "pad1", text: "Auf dem iPad notiert", done: false, position: 0 }),
      t: T0,
      device: "dPad",
      deleted: false,
    };
    cloud.put("dPad", STATE_FILE, encodeStateFile("dPad", [row]).text);
    const waits: number[] = [];
    const base = cloud.backend();
    const backend = {
      ...base,
      read: (file: Parameters<typeof base.read>[0], ms: number) => (waits.push(ms), base.read(file, ms)),
    };
    await runSync(phone, backend, T0 - 1);
    expect([waits, phone.user.todos.length]).toEqual([[], 0]);
    await runSync(phone, backend, T0 + 5_000);
    expect([waits, phone.user.todos.map((one) => one.text)]).toEqual([[5_000], ["Auf dem iPad notiert"]]);
  });
});

describe("what isn't this app's in the Sync folder (a newer app's layout)", () => {
  it("leaves alone a folder whose name isn't a device id and a file name this app doesn't know: nothing read, nothing marked", async () => {
    const cloud = memoryCloud();
    const phone = await device(11);
    const todo = {
      kind: "todo",
      key: "x1",
      value: JSON.stringify({ id: "x1", text: "Fremd", done: false, position: 0 }),
      t: T0,
      device: "dPad",
      deleted: false,
    };
    const bury = { id: "dPad:0.abcdefgh", device: "dPad", seq: 0, t: T0 - MIN, kind: "bury" as const, cardId: "k2" };
    cloud.put("shared.v2", STATE_FILE, encodeStateFile("dPad", [todo]).text);
    cloud.put("dPad", "state-v2.json", encodeStateFile("dPad", [todo]).text);
    cloud.put("dPad", "learning-v2.jsonl", encodeEventFile([bury]));
    await runSync(phone, cloud.backend());
    const events = await phone.db.get("SELECT COUNT(*) AS n FROM learning_event");
    expect([phone.user.todos, Object.keys(phone.device.sync.read), events]).toEqual([[], [], { n: 0 }]);
  });
});
