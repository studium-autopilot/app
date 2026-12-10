/**
 * Which file a merged row rests on while this device's state file stays unwritten (`covered.ts`, docs/sync.md › Files). Each case
 * ends with a new device that must find every row the others hold. The covered state is the relay's only: these run on a backend
 * that skips echo writes as the relay does (`SyncBackend.skipEchoWrites`); iCloud writes after every merge.
 */
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { encodeStateFile, STATE_FILE, type Clock, type SyncRow } from "@studium-autopilot/core";
import { markSeen, type DocumentRow } from "@studium-autopilot/uni";
import type { Runtime } from "../runtime";
import * as study from "../studyActions";
import type { SyncFile } from "./backend";
import { memoryCloud, type MemoryCloud } from "./memoryCloud";
import { runSync } from "./runSync";
import { closeRuntime, raceDevice } from "./testing/hookedRuntime";
import { recording } from "./testing/recording";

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

const skippingCloud = () => memoryCloud("account-1", { skipEchoWrites: true });
const todos = (rt: Runtime) => rt.user.todos.map((todo) => todo.text).sort();
const stateOf = (cloud: MemoryCloud, id: string) => cloud.files.get(`${id}/${STATE_FILE}`)?.text ?? "";
const syncAll = async (cloud: MemoryCloud, ...devices: Runtime[]) => {
  for (const rt of devices) await runSync(rt, cloud.backend());
};

const todoRow = (device: string, key: string, text: string, t: number): SyncRow => ({
  kind: "todo", key, value: JSON.stringify({ id: key, text, done: false, position: 1 }), t, device, deleted: false,
});
const putState = (cloud: MemoryCloud, device: string, rows: SyncRow[]) => cloud.put(device, STATE_FILE, encodeStateFile(device, rows).text);

const doc = (id: string): DocumentRow => ({
  id, courseId: "1000", parentId: "1000", type: "file", title: "Folien", url: "https://x", description: "", properties: ["pdf"], extension: "pdf",
  size: 1, modifiedDate: null, listing: "", position: 0, blockTitle: "", name: `${id}.pdf`, firstSeenAt: 0, removedAt: null, file: "local",
  downloadStartedAt: null, sha256: "v1", bytes: 1, fileModifiedAt: 1, fileListing: "", downloadedAt: 0, oversize: false, failures: 0,
  retryAt: 0, deletedAt: null,
});

describe("a merged row rests on the state file of the device it names", () => {
  it("an acknowledgment a successor took over, read from the file of the device that adopted it, is written: it names the device that acknowledged the predecessor", async () => {
    const cloud = skippingCloud();
    const phone = await device(11);
    const pad = await device(23);
    const mac = await device(37);
    await study.addTodo(phone, { text: "Telefon" });
    await study.addTodo(pad, { text: "iPad" });
    await syncAll(cloud, phone, pad, mac, phone, pad, mac);
    // The Mac acknowledges the slides; the iPad, which lists them too, takes that in.
    await mac.documentStore.putDocument(doc("1001"));
    await markSeen(mac.documentStore, ["1001"], clock);
    await runSync(mac, cloud.backend());
    await pad.documentStore.putDocument(doc("1001"));
    await runSync(pad, cloud.backend());
    const padBefore = stateOf(cloud, pad.device.deviceId);
    // The teacher replaced the slides: the iPad's refresh moves the acknowledgment to the successor, with the Mac's stamp.
    const from = await pad.documentStore.state("1001");
    if (!from) throw new Error("the iPad holds no acknowledgment");
    await pad.documentStore.putDocument(doc("1005"));
    await pad.documentStore.putState({ ...from, id: "1005", updatedAt: now }, from);
    await pad.documentStore.deleteDocument("1001");
    await runSync(pad, cloud.backend());
    expect(stateOf(cloud, pad.device.deviceId)).toContain('"1005"');
    // The phone lists the successor only and takes the acknowledgment from the iPad's file; the Mac's holds none of it.
    await phone.documentStore.putDocument(doc("1005"));
    await runSync(phone, cloud.backend());
    expect(stateOf(cloud, phone.device.deviceId)).toContain('"1005"');
    // The iPad's Quick Start clone, from before, wins; the old iPad is erased.
    cloud.put(pad.device.deviceId, STATE_FILE, padBefore);
    await runSync(phone, cloud.backend());
    const fresh = await device(41);
    await fresh.documentStore.putDocument(doc("1005"));
    await runSync(fresh, cloud.backend());
    expect(fresh.documentStore.seenRows().map((row) => [row.key, row.device])).toEqual([["1005", mac.device.deviceId]]);
  });

  it("a profile merged field by field, read from a third device's file while a listing that isn't complete leaves out the file of the device it names, is written", async () => {
    const cloud = skippingCloud();
    const phone = await device(11);
    const pad = await device(23);
    const mac = await device(37);
    await study.writeProfile(phone, { studyStart: "WS 2025/26", track: "economics", leaveSemesters: [], onboarded: true }, "firstStart");
    await syncAll(cloud, phone, pad, mac, phone, pad, mac);
    const phoneBefore = stateOf(cloud, phone.device.deviceId);
    now += MIN;
    await study.writeProfile(phone, { targetGrade: 1.7 }, "edit");
    now += MIN;
    await study.writeProfile(pad, { firstName: "Alex" }, "edit");
    await runSync(pad, cloud.backend());
    // The Mac reads the iPad's file with the Vorname, then the phone merges both fields; the row is stamped as the iPad's.
    await runSync(mac, cloud.backend());
    await runSync(phone, cloud.backend());
    // iCloud's listing leaves the iPad's file out (it took too long): the iPad's file isn't gone, only unlisted.
    await runSync(mac, cloud.backend({ unlisted: (file) => file.device === pad.device.deviceId }));
    expect([mac.user.profile.targetGrade, mac.user.profile.firstName]).toEqual([1.7, "Alex"]);
    // The phone's clone, from before the edit, wins; the old phone is erased.
    cloud.put(phone.device.deviceId, STATE_FILE, phoneBefore);
    await runSync(mac, cloud.backend());
    const fresh = await device(41);
    await runSync(fresh, cloud.backend());
    expect([fresh.user.profile.targetGrade, fresh.user.profile.firstName]).toEqual([1.7, "Alex"]);
  });

  it("a row of a device whose state file this device hasn't read rests on every file: the one that brought it going back is seen while that device's own file is still downloading", async () => {
    const cloud = skippingCloud();
    const phone = await device(11);
    await study.addTodo(phone, { text: "Telefon" });
    await syncAll(cloud, phone, phone);
    const [tablet, watch] = ["dTablet0001", "dWatch00001"];
    const tablets = todoRow(tablet, "t", "Tablet", T0 + 1);
    // The tablet's file carries a row of a device with no file here (bridged from the other backend): covered, not written.
    putState(cloud, tablet, [tablets, todoRow(watch, "w", "Über den Server", T0 + 2)]);
    await runSync(phone, cloud.backend());
    expect(stateOf(cloud, phone.device.deviceId)).not.toContain("Über den Server");
    // That device's older file appears and is still downloading when the tablet's goes back.
    putState(cloud, watch, [todoRow(watch, "v", "Uhr", T0)]);
    putState(cloud, tablet, [tablets]);
    await runSync(phone, cloud.backend({ pending: (file) => file.device === watch }));
    expect(stateOf(cloud, phone.device.deviceId)).toContain("Über den Server");
    const fresh = await device(41);
    await runSync(fresh, cloud.backend());
    expect(todos(fresh)).toEqual(["Tablet", "Telefon", "Uhr", "Über den Server"]);
  });
});

describe("the covered state", () => {
  it("goes once the device read another device's file while it held a state of its own, also when it holds the covered one again later", async () => {
    const cloud = skippingCloud();
    const phone = await device(11);
    const pad = await device(23);
    await study.addTodo(phone, { text: "Telefon" });
    await pad.documentStore.putDocument(doc("1001"));
    await markSeen(pad.documentStore, ["1001"], clock);
    await syncAll(cloud, phone, pad, phone, pad, phone);
    const padBefore = stateOf(cloud, pad.device.deviceId);
    await study.addTodo(pad, { text: "iPad" });
    await runSync(pad, cloud.backend());
    await runSync(phone, cloud.backend());
    expect(stateOf(cloud, phone.device.deviceId)).not.toContain('"iPad"');
    // The phone's refresh lists the document whose acknowledgment it took from the iPad's file: a state of its own.
    await phone.documentStore.putDocument(doc("1001"));
    // The iPad's clone, from before its to-do, wins; the phone reads it while its own file's read-back doesn't come.
    cloud.put(pad.device.deviceId, STATE_FILE, padBefore);
    const own = (file: SyncFile) => file.device === phone.device.deviceId;
    await runSync(phone, cloud.backend({ versionless: own, pending: own }));
    // A later refresh finds the document gone: the phone holds the covered state again.
    await phone.documentStore.deleteDocument("1001");
    await runSync(phone, cloud.backend());
    const fresh = await device(41);
    await runSync(fresh, cloud.backend());
    expect(todos(fresh)).toContain("iPad");
  });

  it("holds with acknowledgments among the rows: a merge of another device's rows only writes no state file, once or twice", async () => {
    const cloud = skippingCloud();
    const phone = await device(11);
    const pad = await device(23);
    await phone.documentStore.putDocument(doc("1001"));
    await markSeen(phone.documentStore, ["1001"], clock);
    await pad.documentStore.putDocument(doc("1002"));
    await markSeen(pad.documentStore, ["1002"], clock);
    await phone.documentStore.putDocument(doc("1002"));
    await syncAll(cloud, phone, pad, phone, pad, phone);
    const backend = recording(cloud.backend());
    for (const text of ["iPad 1", "iPad 2"]) {
      await study.addTodo(pad, { text });
      await runSync(pad, cloud.backend());
      await runSync(phone, backend);
    }
    expect(todos(phone)).toEqual(["iPad 1", "iPad 2"]);
    expect(backend.recorded.writes).toEqual([]);
  });
});
