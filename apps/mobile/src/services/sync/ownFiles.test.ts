import { copyFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  decodeStateFile,
  encodeEventFile,
  encodeStateFile,
  eventFileName,
  STATE_FILE,
  type Clock,
  type SyncRow,
} from "@studium-autopilot/core";
import { addDeck, addNote } from "../cardActions";
import { cardAction, rateCard } from "../learningLog";
import type { Runtime } from "../runtime";
import * as study from "../studyActions";
import { createTestEnvironment } from "../testing/nodeDeps";
import { memoryCloud, type MemoryCloud } from "./memoryCloud";
import { runSync, setSync } from "./runSync";
import { closeRuntime, raceDevice } from "./testing/hookedRuntime";

const T0 = Date.UTC(2026, 10, 16, 13, 0);
const MIN = 60_000;
const clock: Clock = { now: () => T0 };

const runtimes: Runtime[] = [];
afterEach(async () => {
  for (const rt of runtimes.splice(0)) await closeRuntime(rt);
});

async function device(seed: number): Promise<Runtime> {
  const { rt } = await raceDevice(seed, clock);
  runtimes.push(rt);
  return rt;
}

/** A to-do as the device's own state file has it, from before (an earlier install, or the database before a restore). */
function earlierTodo(cloud: MemoryCloud, me: string): void {
  const row: SyncRow = {
    kind: "todo",
    key: "t-earlier",
    value: JSON.stringify({ id: "t-earlier", text: "Früher notiert", done: false, position: 0 }),
    t: T0 - 60 * MIN,
    device: me,
    deleted: false,
  };
  cloud.put(me, STATE_FILE, encodeStateFile(me, [row]).text);
}

const todos = (rt: Runtime) => rt.user.todos.map((todo) => todo.text).sort();
const stateText = (cloud: MemoryCloud, me: string) => cloud.files.get(`${me}/${STATE_FILE}`)?.text ?? "";

describe("this device's own files in the cloud", () => {
  it("aren't written over while a listed one reads as missing, and are merged once it comes", async () => {
    const cloud = memoryCloud();
    const rt = await device(11);
    const me = rt.device.deviceId;
    await study.addTodo(rt, { text: "Heute notiert" });
    earlierTodo(cloud, me);
    await runSync(rt, cloud.backend({ missing: (file) => file.device === me }));
    expect(stateText(cloud, me)).toContain("Früher notiert");
    expect(stateText(cloud, me)).not.toContain("Heute notiert");
    expect(rt.device.sync.lastSyncAt).toBeNull();

    await runSync(rt, cloud.backend());
    expect(todos(rt)).toEqual(["Früher notiert", "Heute notiert"]);
    expect(stateText(cloud, me)).toContain("Früher notiert");
    expect(stateText(cloud, me)).toContain("Heute notiert");
  });

  it("aren't written over while an incomplete listing leaves them out, and are merged once listed", async () => {
    const cloud = memoryCloud();
    const rt = await device(11);
    const me = rt.device.deviceId;
    await study.addTodo(rt, { text: "Heute notiert" });
    earlierTodo(cloud, me);
    await runSync(rt, cloud.backend({ unlisted: (file) => file.device === me }));
    expect(stateText(cloud, me)).not.toContain("Heute notiert");
    expect(rt.device.sync.lastSyncAt).toBeNull();

    await runSync(rt, cloud.backend());
    expect(todos(rt)).toEqual(["Früher notiert", "Heute notiert"]);
    expect(stateText(cloud, me)).toContain("Früher notiert");
  });

  it("wait with a change for a listing that shows them, also when this device wrote them before: unread, they may hold more", async () => {
    const cloud = memoryCloud();
    const phone = await device(11);
    await study.addTodo(phone, { text: "Erste" });
    await runSync(phone, cloud.backend());
    await study.addTodo(phone, { text: "Zweite" });
    const me = phone.device.deviceId;
    const todos = () => {
      const state = decodeStateFile(cloud.files.get(`${me}/${STATE_FILE}`)?.text ?? "");
      return state.kind === "ok" ? state.rows.filter((row) => row.kind === "todo").length : null;
    };
    await runSync(phone, cloud.backend({ unlisted: (file) => file.device === me }));
    expect(todos()).toBe(1);
    await runSync(phone, cloud.backend());
    expect(todos()).toBe(2);
  });

  it("are written again when a complete listing no longer has them, a past month's events too", async () => {
    const cloud = memoryCloud();
    const rt = await device(11);
    const me = rt.device.deviceId;
    const deck = await addDeck(rt, { title: "Makro", moduleCode: null });
    await addNote(rt, deck, { kind: "basic", front: "BIP", back: "?" });
    await rateCard(rt, rt.learning.notes[0]?.id ?? "", 3, 4000);
    await runSync(rt, cloud.backend());
    const month = `${me}/learning-2026-11.jsonl`;
    expect([...cloud.files.keys()].sort()).toEqual([month, `${me}/${STATE_FILE}`]);
    // The student deleted the app's data in iCloud (or a file got lost); nothing changed on the device since.
    cloud.remove(me, STATE_FILE);
    cloud.remove(me, "learning-2026-11.jsonl");
    await runSync(rt, cloud.backend());
    expect([...cloud.files.keys()].sort()).toEqual([month, `${me}/${STATE_FILE}`]);
    expect(cloud.files.get(month)?.text).toContain('"kind":"rate"');
  });

  it("are written where a complete listing shows they don't exist", async () => {
    const cloud = memoryCloud();
    const rt = await device(11);
    await study.addTodo(rt, { text: "Heute notiert" });
    await runSync(rt, cloud.backend());
    expect(stateText(cloud, rt.device.deviceId)).toContain("Heute notiert");
    expect(rt.device.sync.lastSyncAt).toBe(T0);
  });
});

describe("a sync that is turned off on the way", () => {
  it("merges nothing once the switch is off or the demo began while it read", async () => {
    for (const stop of ["switch", "demo"] as const) {
      const cloud = memoryCloud();
      const phone = await device(11);
      const row: SyncRow = {
        kind: "todo",
        key: "pad1",
        value: JSON.stringify({ id: "pad1", text: "Auf dem iPad notiert", done: false, position: 0 }),
        t: T0 - MIN,
        device: "dPad",
        deleted: false,
      };
      cloud.put("dPad", STATE_FILE, encodeStateFile("dPad", [row]).text);
      const backend = cloud.backend();
      const reading = {
        ...backend,
        read: async (...args: Parameters<typeof backend.read>) => {
          const read = await backend.read(...args);
          if (stop === "switch") void setSync(phone, "sync", { on: false });
          else phone.device = { ...phone.device, demo: true };
          return read;
        },
      };
      expect(await runSync(phone, reading)).toEqual({ kind: "skipped" });
      const rows = await phone.db.all("SELECT key FROM user_row");
      expect({ stop, todos: todos(phone), rows }).toEqual({ stop, todos: [], rows: [] });
    }
  });

  it("writes nothing more once the switch is off, nor once the demo begins while it writes", async () => {
    for (const stop of ["switch", "demo"] as const) {
      const cloud = memoryCloud();
      const phone = await raceDevice(11, clock);
      runtimes.push(phone.rt);
      await study.addTodo(phone.rt, { text: "Heute notiert" });
      // The moment the sync looks up this device's events, right before it writes its files.
      phone.hooks.onQuery = {
        sql: "SELECT t FROM learning_event WHERE source IS NULL",
        run: () => {
          if (stop === "switch") void setSync(phone.rt, "sync", { on: false });
          else phone.rt.device = { ...phone.rt.device, demo: true };
        },
      };
      await runSync(phone.rt, cloud.backend());
      expect({ stop, files: [...cloud.files.keys()] }).toEqual({ stop, files: [] });
    }
  });
});

describe("an own file that is listed but can't be read yet", () => {
  it("writes none of its own files before it read them, so what they hold since an older copy of the database stays", async () => {
    let now = T0;
    const clock: Clock = { now: () => now };
    const env = createTestEnvironment();
    const cloud = memoryCloud();
    const first = await raceDevice(11, clock, env);
    await addDeck(first.rt, { title: "Makro", moduleCode: null });
    await runSync(first.rt, cloud.backend());
    await closeRuntime(first.rt);
    copyFileSync(env.dbPath, join(env.root, "older.db"));
    now += MIN;
    const later = await raceDevice(13, clock, env);
    await addDeck(later.rt, { title: "Mikro", moduleCode: null });
    await runSync(later.rt, cloud.backend());
    await closeRuntime(later.rt);

    // The database as it was before "Mikro", and an edit before the own state file's bytes are here.
    copyFileSync(join(env.root, "older.db"), env.dbPath);
    const again = await raceDevice(11, clock, env);
    runtimes.push(again.rt);
    const id = again.rt.device.deviceId;
    now += MIN;
    await addDeck(again.rt, { title: "Statistik", moduleCode: null });
    await runSync(again.rt, cloud.backend({ pending: (file) => file.device === id }));
    for (let i = 0; i < 2; i++) {
      now += MIN;
      await runSync(again.rt, cloud.backend());
    }
    const titles = await again.rt.db.all<{ title: string }>(
      "SELECT json_extract(value, '$.title') AS title FROM user_row WHERE kind = 'deck' ORDER BY 1",
    );
    expect(titles.map((row) => row.title)).toEqual(["Makro", "Mikro", "Statistik"]);
  });
});

describe("a listing that says it is complete before it has the other devices' files", () => {
  it("leaves a first start's profile provisional, so the other device's profile still wins once listed", async () => {
    let now = T0;
    const cloud = memoryCloud();
    const { rt: phone } = await raceDevice(11, { now: () => now });
    runtimes.push(phone);
    await study.writeProfile(
      phone,
      { studyStart: "WS 2025/26", track: "economics", leaveSemesters: [], onboarded: true },
      "firstStart",
    );
    await study.writeProfile(phone, { firstName: "Alex" }, "edit");
    await runSync(phone, cloud.backend());
    now += MIN;
    const { rt: ipad } = await raceDevice(29, { now: () => now });
    runtimes.push(ipad);
    await study.writeProfile(
      ipad,
      { studyStart: "WS 2026/27", track: "open", leaveSemesters: [], onboarded: true },
      "firstStart",
    );
    // iCloud's first gathering on the new iPad: finished, but without the phone's files.
    await runSync(ipad, cloud.backend({ behind: (file) => file.device === phone.device.deviceId }));
    now += 10 * MIN;
    await runSync(ipad, cloud.backend());
    await runSync(phone, cloud.backend());
    const kept = { studyStart: "WS 2025/26", track: "economics", firstName: "Alex" };
    expect([phone.user.profile, ipad.user.profile]).toMatchObject([kept, kept]);
  });
});

describe("another device's month file of the same month", () => {
  it("leaves this device's own month file as it is: what it holds is read from the own file only", async () => {
    const cloud = memoryCloud();
    const phone = await device(11);
    await cardAction(phone, "k1", "bury");
    await runSync(phone, cloud.backend());
    await runSync(phone, cloud.backend());
    const own = `${phone.device.deviceId}/${eventFileName("2026-11")}`;
    const written = cloud.files.get(own)?.version;
    const bury = { id: "dPad:0.abcdefgh", device: "dPad", seq: 0, t: T0 - MIN, kind: "bury" as const, cardId: "k2" };
    cloud.put("dPad", eventFileName("2026-11"), encodeEventFile([bury]));
    await runSync(phone, cloud.backend());
    await runSync(phone, cloud.backend());
    expect(cloud.files.get(own)?.version).toBe(written);
  });
});

describe("a listing that isn't complete", () => {
  it("leaves a first start's profile to the other device's once its file is listed", async () => {
    const cloud = memoryCloud();
    const phone = await device(11);
    await study.writeProfile(
      phone,
      { studyStart: "WS 2025/26", track: "economics", leaveSemesters: [], firstName: "Alex", onboarded: true },
      "firstStart",
    );
    await runSync(phone, cloud.backend());
    const ipad = await device(29);
    await study.writeProfile(
      ipad,
      { studyStart: "WS 2026/27", track: "open", leaveSemesters: [], onboarded: true },
      "firstStart",
    );
    await runSync(ipad, cloud.backend({ unlisted: (file) => file.device === phone.device.deviceId }));
    await runSync(ipad, cloud.backend());
    expect(ipad.user.profile).toMatchObject({ studyStart: "WS 2025/26", firstName: "Alex" });
  });
});
