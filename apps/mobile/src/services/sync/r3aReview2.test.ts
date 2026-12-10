/**
 * R3a review round 2: convergence after a merge that leaves this device's state file unwritten (the covered state). Each case ends
 * with a fresh device that must find every row the others hold. Each runs through iCloud, which writes after every merge as main
 * does, and through a backend that skips echo writes as the relay does (`SyncBackend.skipEchoWrites`).
 */
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { encodeStateFile, STATE_FILE, type Clock, type SyncRow } from "@studium-autopilot/core";
import { markSeen, type DocumentRow } from "@studium-autopilot/uni";
import type { Runtime } from "../runtime";
import * as study from "../studyActions";
import type { SyncBackend } from "./backend";
import { memoryCloud, type MemoryCloud } from "./memoryCloud";
import { runSync } from "./runSync";
import { closeRuntime, raceDevice } from "./testing/hookedRuntime";

const T0 = Date.UTC(2026, 10, 16, 13, 0);
const MIN = 60_000;
let now = T0;
const clock: Clock = { now: () => now };

const runtimes: Runtime[] = [];
beforeEach(() => {
  now = T0;
});
afterEach(async () => {
  for (const rt of runtimes.splice(0)) await closeRuntime(rt);
});

async function device(seed: number): Promise<Runtime> {
  const { rt } = await raceDevice(seed, clock);
  runtimes.push(rt);
  return rt;
}

const todos = (rt: Runtime) => rt.user.todos.map((todo) => todo.text).sort();
const stateOf = (cloud: MemoryCloud, id: string) => cloud.files.get(`${id}/${STATE_FILE}`)?.text ?? "";
const syncAll = async (cloud: MemoryCloud, ...devices: Runtime[]) => {
  for (const rt of devices) await runSync(rt, cloud.backend());
};

/** A backend that counts this device's state file writes. */
function counting(cloud: MemoryCloud, tally: { n: number }, conditions: Parameters<MemoryCloud["backend"]>[0] = {}): SyncBackend {
  const inner = cloud.backend(conditions);
  return {
    ...inner,
    write: (device, name, text) => {
      if (name === STATE_FILE) tally.n++;
      return inner.write(device, name, text);
    },
  };
}

/**
 * iCloud writes this device's state file after every merge, as main (6ae36de9) does: the trade's counts are main's. The relay leaves
 * a merge of rows its files carry unwritten.
 */
const BACKENDS = [
  { name: "iCloud", skipEchoWrites: false, main: { rounds: [8, 8, 12], lag: 1 } },
  { name: "the relay", skipEchoWrites: true, main: null },
];

const todoRow = (device: string, key: string, text: string, t: number): SyncRow => ({
  kind: "todo", key, value: JSON.stringify({ id: key, text, done: false, position: 1 }), t, device, deleted: false,
});

const doc = (id: string): DocumentRow => ({
  id, courseId: "1000", parentId: "1000", type: "file", title: id, url: "https://x", description: "", properties: ["pdf"], extension: "pdf",
  size: 1, modifiedDate: null, listing: "", position: 0, blockTitle: "", name: `${id}.pdf`, firstSeenAt: 0, removedAt: null, file: "local",
  downloadStartedAt: null, sha256: "v1", bytes: 1, fileModifiedAt: 1, fileListing: "", downloadedAt: 0, oversize: false, failures: 0,
  retryAt: 0, deletedAt: null,
});

describe.each(BACKENDS)("R3a review 2 through $name: one file going back", ({ skipEchoWrites }) => {
  it("M2-1: a profile merged field by field reaches a new device after the file that carried one field goes back", async () => {
    const cloud = memoryCloud("account-1", { skipEchoWrites });
    const phone = await device(11);
    const pad = await device(23);
    const mac = await device(37);
    await study.writeProfile(phone, { studyStart: "WS 2025/26", track: "economics", leaveSemesters: [], onboarded: true }, "firstStart");
    await syncAll(cloud, phone, pad, mac, phone, pad, mac);
    const phoneBefore = stateOf(cloud, phone.device.deviceId);
    // Offline, the phone sets the Zielnote, then the iPad the Vorname (later: the merged row is stamped as the iPad's).
    now += MIN;
    await study.writeProfile(phone, { targetGrade: 1.7 }, "edit");
    now += MIN;
    await study.writeProfile(pad, { firstName: "Alex" }, "edit");
    await runSync(pad, cloud.backend());
    // The phone merges both fields and writes them; its file is the only one with the Zielnote.
    await runSync(phone, cloud.backend());
    expect(stateOf(cloud, phone.device.deviceId)).toContain("1.7");
    // The Mac takes the merged row from the phone's file: covered, not written.
    await runSync(mac, cloud.backend());
    expect([mac.user.profile.targetGrade, mac.user.profile.firstName]).toEqual([1.7, "Alex"]);
    // The phone's Quick Start clone (database from before the edit) wrote at the same moment and iCloud kept its version; the old
    // phone is erased. The iPad hasn't synced since.
    cloud.put(phone.device.deviceId, STATE_FILE, phoneBefore);
    await runSync(mac, cloud.backend());
    const fresh = await device(41);
    await runSync(fresh, cloud.backend());
    expect([fresh.user.profile.targetGrade, fresh.user.profile.firstName]).toEqual([1.7, "Alex"]);
  });

  it("a file going back to an older version of the same row: the newer version reaches a new device", async () => {
    const cloud = memoryCloud("account-1", { skipEchoWrites });
    const phone = await device(11);
    const pad = await device(23);
    await study.addTodo(pad, { text: "Abgeben" });
    await study.addTodo(phone, { text: "Telefon" });
    await syncAll(cloud, pad, phone, pad, phone, pad, phone);
    const padBefore = stateOf(cloud, pad.device.deviceId);
    now += MIN;
    await study.setTodoDone(pad, pad.user.todos.find((todo) => todo.text === "Abgeben")?.id ?? "", true);
    await runSync(pad, cloud.backend());
    await runSync(phone, cloud.backend());
    // The iPad's clone, from before the tick, wins; the old iPad is erased.
    cloud.put(pad.device.deviceId, STATE_FILE, padBefore);
    await runSync(phone, cloud.backend());
    const fresh = await device(41);
    await runSync(fresh, cloud.backend());
    expect(fresh.user.todos.find((todo) => todo.text === "Abgeben")?.done).toBe(true);
  });

  it("the same file going back twice: the row the second loses still reaches a new device", async () => {
    const cloud = memoryCloud("account-1", { skipEchoWrites });
    const phone = await device(11);
    await study.addTodo(phone, { text: "Telefon" });
    await syncAll(cloud, phone, phone);
    const tablet = "dTablet0001";
    const [a, b, c] = [todoRow(tablet, "a", "A", T0 + 1), todoRow(tablet, "b", "B", T0 + 2), todoRow(tablet, "c", "C", T0 + 3)];
    const put = (rows: SyncRow[]) => cloud.put(tablet, STATE_FILE, encodeStateFile(tablet, rows).text);
    put([a]);
    await runSync(phone, cloud.backend());
    put([a, b]);
    await runSync(phone, cloud.backend());
    put([a]); // first time back: the phone writes its own whole
    await runSync(phone, cloud.backend());
    expect(stateOf(cloud, phone.device.deviceId)).toContain('"B"');
    put([a, b, c]); // the clone goes on, with B from the phone's file and C of its own
    await runSync(phone, cloud.backend());
    put([a, b]); // second time back
    await runSync(phone, cloud.backend());
    const fresh = await device(41);
    await runSync(fresh, cloud.backend());
    expect(todos(fresh)).toEqual(["A", "B", "C", "Telefon"]);
  });

  it("an acknowledgment that left its device's file with its document is written by the device that holds it", async () => {
    const cloud = memoryCloud("account-1", { skipEchoWrites });
    const phone = await device(11);
    const pad = await device(23);
    await study.addTodo(phone, { text: "Telefon" });
    await syncAll(cloud, phone, phone);
    await phone.documentStore.putDocument(doc("1001"));
    await pad.documentStore.putDocument(doc("1001"));
    await markSeen(pad.documentStore, ["1001"], clock);
    await runSync(pad, cloud.backend());
    await runSync(phone, cloud.backend());
    // iCloud writes the acknowledgment it merged; the relay leaves it to the iPad's file.
    expect(stateOf(cloud, phone.device.deviceId).includes("documentSeen")).toBe(!skipEchoWrites);
    // The iPad no longer lists the document (its refresh found it gone; the phone's hasn't run yet).
    await pad.documentStore.deleteDocument("1001");
    await runSync(pad, cloud.backend());
    expect(stateOf(cloud, pad.device.deviceId)).not.toContain("documentSeen");
    await runSync(phone, cloud.backend());
    expect(stateOf(cloud, phone.device.deviceId)).toContain("documentSeen");
    const fresh = await device(41);
    await fresh.documentStore.putDocument(doc("1001"));
    await runSync(fresh, cloud.backend());
    expect(fresh.documentStore.seenRows().map((row) => [row.key, row.device])).toEqual([["1001", pad.device.deviceId]]);
  });

  it("a stale complete listing (an older version, its older bytes) costs one write and loses nothing", async () => {
    const cloud = memoryCloud("account-1", { skipEchoWrites });
    const phone = await device(11);
    const pad = await device(23);
    await study.addTodo(pad, { text: "A" });
    await study.addTodo(phone, { text: "Telefon" });
    await syncAll(cloud, pad, phone, pad, phone, pad, phone);
    const padId = pad.device.deviceId;
    const old = { ...cloud.files.get(`${padId}/${STATE_FILE}`)! };
    await study.addTodo(pad, { text: "B" });
    await runSync(pad, cloud.backend());
    await runSync(phone, cloud.backend());
    const inner = cloud.backend();
    const isPadState = (file: { device: string; name: string }) => file.device === padId && file.name === STATE_FILE;
    const stale: SyncBackend = {
      ...inner,
      list: async (since) => {
        const answer = await inner.list(since);
        return "files" in answer ? { ...answer, files: answer.files.map((f) => (isPadState(f) ? { ...f, version: String(old.version) } : f)) } : answer;
      },
      read: async (file, wait) => (isPadState(file) ? { kind: "ok", text: old.text } : inner.read(file, wait)),
    };
    const tally = { n: 0 };
    await runSync(phone, { ...stale, write: (d, n, t) => ((tally.n += n === STATE_FILE ? 1 : 0), stale.write(d, n, t)) });
    await runSync(phone, counting(cloud, tally));
    await runSync(phone, counting(cloud, tally));
    expect(tally.n).toBeLessThanOrEqual(1);
    const fresh = await device(41);
    await runSync(fresh, cloud.backend());
    expect(todos(fresh)).toEqual(["A", "B", "Telefon"]);
  });

  it("a sync killed between its covered merge and its marks: the next one comes to the same rows", async () => {
    const cloud = memoryCloud("account-1", { skipEchoWrites });
    const phone = await device(11);
    const pad = await device(23);
    await study.addTodo(phone, { text: "Telefon" });
    await syncAll(cloud, phone, phone);
    await study.addTodo(pad, { text: "iPad" });
    await runSync(pad, cloud.backend());
    const killed: SyncBackend = { ...cloud.backend(), full: async () => { throw new Error("killed"); } };
    await expect(runSync(phone, killed)).rejects.toThrow("killed");
    await syncAll(cloud, phone, phone);
    cloud.remove(pad.device.deviceId, STATE_FILE); // and then the iPad's folder is lost
    await syncAll(cloud, phone);
    const fresh = await device(41);
    await runSync(fresh, cloud.backend());
    expect(todos(fresh)).toEqual(["Telefon", "iPad"]);
  });
});

describe.each(BACKENDS)("R3a review 2 through $name: the documented limit, two files going back", ({ skipEchoWrites }) => {
  it("a third device's row taken from a second file after the third's own file went back reaches a new device", async () => {
    const cloud = memoryCloud("account-1", { skipEchoWrites });
    const phone = await device(11);
    const pad = await device(23);
    const mac = await device(37);
    const old = await device(43);
    await study.addTodo(old, { text: "Altes Gerät" });
    await study.addTodo(mac, { text: "Mac 0" });
    await study.addTodo(pad, { text: "iPad 0" });
    await study.addTodo(phone, { text: "Telefon 0" });
    await syncAll(cloud, old, mac, pad, phone, old, mac, pad, phone);
    const macBefore = stateOf(cloud, mac.device.deviceId);
    const padBefore = stateOf(cloud, pad.device.deviceId);
    now += MIN;
    await study.addTodo(mac, { text: "Vom Mac" });
    await runSync(mac, cloud.backend());
    // The iPad writes its state whole without a change of its own (a complete listing that lacked the old device's folder).
    await runSync(pad, cloud.backend({ behind: (file) => file.device === old.device.deviceId }));
    expect(stateOf(cloud, pad.device.deviceId)).toContain("Vom Mac");
    // The Mac's clone wins, then the phone syncs and takes the row from the iPad's file; then the iPad's clone wins too.
    cloud.put(mac.device.deviceId, STATE_FILE, macBefore);
    await runSync(phone, cloud.backend());
    cloud.put(pad.device.deviceId, STATE_FILE, padBefore);
    await runSync(phone, cloud.backend());
    const fresh = await device(41);
    await runSync(fresh, cloud.backend());
    expect(todos(fresh)).toContain("Vom Mac");
  });
});

describe.each(BACKENDS)("R3a review 2 through $name: the trade, state file writes", ({ name, skipEchoWrites, main }) => {
  it("three devices, each adding a to-do in turn and all syncing after it", async () => {
    const cloud = memoryCloud("account-1", { skipEchoWrites });
    const devices = [await device(11), await device(23), await device(37)];
    const tallies = devices.map(() => ({ n: 0 }));
    for (let round = 0; round < 12; round++) {
      now += MIN;
      await study.addTodo(devices[round % 3]!, { text: `R${round}` });
      for (const [i, rt] of devices.entries()) await runSync(rt, counting(cloud, tallies[i]!));
    }
    console.log(`TRADE ${name} rounds: state writes ${JSON.stringify(tallies.map((one) => one.n))}`);
    if (main) expect(tallies.map((one) => one.n)).toEqual(main.rounds);
    const fresh = await device(41);
    await runSync(fresh, cloud.backend());
    expect(todos(fresh).length).toBe(12);
  });

  it("a row reaching a device through a second file while its own device's file is still downloading", async () => {
    const cloud = memoryCloud("account-1", { skipEchoWrites });
    const [phone, pad, mac] = [await device(11), await device(23), await device(37)];
    await study.addTodo(phone, { text: "Telefon" });
    await study.addTodo(pad, { text: "iPad" });
    await study.addTodo(mac, { text: "Mac" });
    await syncAll(cloud, phone, pad, mac, phone, pad, mac);
    now += MIN;
    await study.addTodo(phone, { text: "Neu" });
    await runSync(phone, cloud.backend());
    await runSync(pad, cloud.backend());
    await study.addTodo(pad, { text: "iPad 2" });
    await runSync(pad, cloud.backend());
    const tally = { n: 0 };
    await runSync(mac, counting(cloud, tally, { pending: (file) => file.device === phone.device.deviceId }));
    await runSync(mac, counting(cloud, tally));
    console.log(`TRADE ${name} lag: mac state writes ${tally.n}`);
    if (main) expect(tally.n).toBe(main.lag);
    expect(todos(mac)).toContain("Neu");
  });
});
