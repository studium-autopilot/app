import { demoBoards } from "@studium-autopilot/demo";
import { afterEach, describe, expect, it } from "vitest";
import { encodeStateFile, STATE_FILE, type Clock, type SyncRow } from "@studium-autopilot/core";
import { loadDeviceValues } from "../../data/deviceRepo";
import { allRows } from "../../data/userRows";
import { RELAY_PAGES_CONSENT_VERSION } from "../relay/keeper";
import type { Runtime } from "../runtime";
import * as study from "../studyActions";
import { memoryCloud, type MemoryCloud } from "./memoryCloud";
import { runSync, setSync } from "./runSync";
import { closeRuntime, raceDevice } from "./testing/hookedRuntime";
import { recording } from "./testing/recording";

const T0 = Date.UTC(2026, 10, 16, 13, 0);
const MIN = 60_000;
const clock: Clock = { now: () => T0 };

const runtimes: Runtime[] = [];
afterEach(async () => {
  for (const rt of runtimes.splice(0)) await closeRuntime(rt);
});

async function device(seed: number, relayOn = true): Promise<Runtime> {
  const { rt } = await raceDevice(seed, clock);
  runtimes.push(rt);
  if (relayOn) await setSync(rt, "relay", { on: true });
  return rt;
}

/** iCloud, and the relay with its numbered listings and skipped echo writes: two clouds that know nothing of each other. */
const clouds = () => ({
  icloud: memoryCloud("icloud-1"),
  relay: memoryCloud("space-1", { sequenced: true, skipEchoWrites: true }),
});
const todos = (rt: Runtime) => rt.user.todos.map((todo) => todo.text).sort();
const stateText = (cloud: MemoryCloud, device: string) => cloud.files.get(`${device}/${STATE_FILE}`)?.text ?? "";
const todoRow = (device: string, text: string, t: number): SyncRow => ({
  kind: "todo",
  key: `${device}-${t}`,
  value: JSON.stringify({ id: `${device}-${t}`, text, done: false, position: 0 }),
  t,
  device,
  deleted: false,
});

describe("two backends on one device", () => {
  it("each keep their own marks: a sync through one neither reads nor writes again through the other", async () => {
    const { icloud, relay } = clouds();
    const phone = await device(11);
    await study.addTodo(phone, { text: "Heute notiert" });
    const viaICloud = recording(icloud.backend());
    const viaRelay = recording(relay.backend());
    await runSync(phone, viaICloud);
    await runSync(phone, viaRelay, null, "relay");
    expect([phone.device.sync.account, phone.device.relay.account]).toEqual(["icloud-1", "space-1"]);
    expect(
      [stateText(icloud, phone.device.deviceId), stateText(relay, phone.device.deviceId)].map((text) =>
        text.includes("Heute notiert"),
      ),
    ).toEqual([true, true]);

    viaICloud.clear();
    viaRelay.clear();
    await runSync(phone, viaICloud);
    await runSync(phone, viaRelay, null, "relay");
    await runSync(phone, viaICloud);
    expect([viaICloud.recorded.writes, viaRelay.recorded.writes, viaRelay.recorded.lists]).toEqual([
      [],
      [],
      ["unchanged"],
    ]);
    expect([phone.device.sync.lastSyncAt, phone.device.relay.lastSyncAt]).toEqual([T0, T0]);
  });

  it("the relay's switch is its own and starts off; off, nothing goes through it", async () => {
    const { relay } = clouds();
    const phone = await device(11, false);
    await study.addTodo(phone, { text: "Heute notiert" });
    expect(await runSync(phone, relay.backend(), null, "relay")).toEqual({ kind: "skipped" });
    expect([phone.device.sync.on, phone.device.relay.on, relay.files.size]).toEqual([true, false, 0]);
  });

  it("a new device id (another device writes this one's folder) makes every backend write this device's files anew", async () => {
    const { icloud, relay } = clouds();
    const phone = await device(11);
    const old = phone.device.deviceId;
    await study.addTodo(phone, { text: "Heute notiert" });
    await runSync(phone, icloud.backend());
    await runSync(phone, relay.backend(), null, "relay");
    // Another iPhone with this id (a Quick Start) writes the relay's folder.
    relay.put(old, STATE_FILE, encodeStateFile(old, [todoRow(old, "Auf dem anderen iPhone notiert", T0 - MIN)]).text);
    const outcome = await runSync(phone, relay.backend(), null, "relay");
    expect(outcome.kind === "synced" && outcome.merged.renamed).toBe(true);
    const fresh = { wroteState: null, writingState: null, wroteMonths: {}, coveredState: null };
    expect([phone.device.sync, phone.device.relay]).toMatchObject([fresh, fresh]);
    const stored = await loadDeviceValues(phone.db, () => "unused");
    expect([stored.deviceId, stored.sync, stored.relay]).toMatchObject([phone.device.deviceId, fresh, fresh]);

    await runSync(phone, icloud.backend());
    await runSync(phone, relay.backend(), null, "relay");
    const me = phone.device.deviceId;
    expect(
      [icloud, relay].map((cloud) =>
        ["Heute notiert", "Auf dem anderen iPhone notiert"].every((text) => stateText(cloud, me).includes(text)),
      ),
    ).toEqual([true, true]);
  });

  it("rows still bridge: what one backend brought goes up through the other, to a device only there", async () => {
    const { icloud, relay } = clouds();
    const phone = await device(11);
    await study.addTodo(phone, { text: "Heute notiert" });
    await runSync(phone, icloud.backend());
    await runSync(phone, relay.backend(), null, "relay");
    // The PC syncs through the relay only; the iPad through iCloud only.
    relay.put("dPc", STATE_FILE, encodeStateFile("dPc", [todoRow("dPc", "Auf dem PC notiert", T0 - MIN)]).text);
    const viaRelay = recording(relay.backend());
    await runSync(phone, viaRelay, null, "relay");
    // The relay's files carry the PC's row: no echo there.
    expect(viaRelay.recorded.writes).toEqual([]);
    await runSync(phone, icloud.backend());
    expect(stateText(icloud, phone.device.deviceId)).toContain("Auf dem PC notiert");

    const pad = await device(37, false);
    await runSync(pad, icloud.backend());
    expect(todos(pad)).toEqual(["Auf dem PC notiert", "Heute notiert"]);
  });

  it("a bridged row still reaches a new device after the file that brought it went back", async () => {
    const { icloud, relay } = clouds();
    const phone = await device(11);
    const pc = await device(37);
    await study.addTodo(phone, { text: "Heute notiert" });
    await runSync(phone, icloud.backend());
    await runSync(phone, relay.backend(), null, "relay");
    const me = phone.device.deviceId;
    const beforeBridge = stateText(relay, me);
    await study.addTodo(pc, { text: "Auf dem PC notiert" });
    await runSync(pc, relay.backend(), null, "relay");
    // The iPad syncs through iCloud only: the phone bridges its row, and the PC merges it from the phone's file, covered.
    icloud.put("dPad", STATE_FILE, encodeStateFile("dPad", [todoRow("dPad", "Auf dem iPad notiert", T0 - MIN)]).text);
    await runSync(phone, icloud.backend());
    await runSync(phone, relay.backend(), null, "relay");
    await runSync(pc, relay.backend(), null, "relay");
    expect(stateText(relay, pc.device.deviceId)).not.toContain("Auf dem iPad notiert");
    // A second iPhone with the phone's id (a Quick Start) wrote at the same moment and the relay kept its older file; the phone
    // is erased. The row is the iPad's, whose device has no file on the relay.
    relay.put(me, STATE_FILE, beforeBridge);
    await runSync(pc, relay.backend(), null, "relay");
    const mac = await device(41);
    await runSync(mac, relay.backend(), null, "relay");
    expect(todos(mac)).toEqual(["Auf dem PC notiert", "Auf dem iPad notiert", "Heute notiert"]);
  });
});

describe("pages, which may hold health data", () => {
  const agree = (rt: Runtime, version: number) => setSync(rt, "relay", { on: true, consent: { version, at: T0 } });
  const boardRow = (device: string): SyncRow => ({
    kind: "boardEntry",
    key: "gym/e1",
    value: JSON.stringify({ log: "koerper", date: "2026-11-16", values: { gewicht: 71.5 }, at: T0 - MIN }),
    t: T0 - MIN,
    device,
    deleted: false,
  });
  const holdsEntry = async (rt: Runtime) => (await allRows(rt.db)).some((row) => row.kind === "boardEntry");

  it("reach the student's other devices through the relay and never go into iCloud", async () => {
    const { icloud, relay } = clouds();
    const phone = await device(11);
    await agree(phone, RELAY_PAGES_CONSENT_VERSION);
    relay.put("dPc", STATE_FILE, encodeStateFile("dPc", [], [boardRow("dPc")]).text);
    await runSync(phone, relay.backend(), null, "relay");
    expect(await holdsEntry(phone)).toBe(true);
    await study.addTodo(phone, { text: "Heute notiert" });
    await runSync(phone, relay.backend(), null, "relay");
    await runSync(phone, icloud.backend());
    const me = phone.device.deviceId;
    expect(stateText(icloud, me)).toContain("Heute notiert");
    expect([...icloud.files.values()].filter((file) => file.text.includes("gewicht"))).toEqual([]);

    // The PC is gone: the phone's own file carries the entry on to a third device.
    relay.remove("dPc", STATE_FILE);
    await runSync(phone, relay.backend(), null, "relay");
    expect(stateText(relay, me)).toContain("gewicht");
    const mac = await device(41);
    await runSync(mac, relay.backend(), null, "relay");
    expect(await holdsEntry(mac)).toBe(true);
  });

  it("stay out of the relay on a device that agreed to a consent without them", async () => {
    const { relay } = clouds();
    const phone = await device(11);
    await agree(phone, RELAY_PAGES_CONSENT_VERSION - 1);
    relay.put("dPc", STATE_FILE, encodeStateFile("dPc", [], [boardRow("dPc")]).text);
    await runSync(phone, relay.backend(), null, "relay");
    await study.addTodo(phone, { text: "Heute notiert" });
    await runSync(phone, relay.backend(), null, "relay");
    const own = stateText(relay, phone.device.deviceId);
    expect(own).toContain("Heute notiert");
    expect(own).not.toContain("gewicht");
  });

  it("take the entries that still waited in a proposal the student took on another device, the same on every device", async () => {
    const { relay } = clouds();
    const [page] = demoBoards({ now: () => T0 }, ["thesis"]);
    const { board } = page!;
    const entry = { ...page!.entries[0]!, id: `${(T0 - MIN).toString(36).padStart(9, "0")}-00abcdef` };
    const from = { client: "claude.ai", kind: "web" };
    const value = JSON.stringify({ board, from, onToday: true, offer: { board, from, entries: [entry] } });
    const row: SyncRow = { kind: "board", key: board.id, value, t: T0 - MIN, device: "dPc", deleted: false };
    relay.put("dPc", STATE_FILE, encodeStateFile("dPc", [], [row]).text);
    const phone = await device(11);
    const pad = await device(29);
    for (const rt of [phone, pad]) {
      await agree(rt, RELAY_PAGES_CONSENT_VERSION);
      await runSync(rt, relay.backend(), null, "relay");
      expect(rt.user.boards).toMatchObject([{ state: "on", entries: [entry] }]);
    }
    await runSync(phone, relay.backend(), null, "relay");
    expect(stateText(relay, phone.device.deviceId)).toContain(entry.id);
    expect(phone.user.boards[0]?.entries).toHaveLength(1);
  });

  it("are not taken from an iCloud file", async () => {
    const { icloud } = clouds();
    const phone = await device(11);
    icloud.put("dPad", STATE_FILE, encodeStateFile("dPad", [boardRow("dPad")], [boardRow("dPad")]).text);
    await runSync(phone, icloud.backend());
    expect(await holdsEntry(phone)).toBe(false);
  });
});
