import { afterEach, describe, expect, it } from "vitest";
import { encodeStateFile, publishedCalendar, STATE_FILE, type Clock, type SyncRow } from "@studium-autopilot/core";
import { markSeen, type DocumentRow } from "@studium-autopilot/uni";
import { openRuntime } from "../openRuntime";

import type { Runtime } from "../runtime";
import { createTestEnvironment } from "../testing/nodeDeps";
import { memoryCloud } from "./memoryCloud";
import { runSync } from "./runSync";

const T0 = Date.UTC(2026, 10, 16, 13, 0);
const MIN = 60_000;
const clock: Clock = { now: () => T0 };

const runtimes: Runtime[] = [];
afterEach(async () => {
  for (const rt of runtimes.splice(0)) {
    await rt.search.close();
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

const document = (id: string, sha: string): DocumentRow => ({
  id,
  courseId: "1000",
  parentId: "1000",
  type: "file",
  title: id,
  url: "https://x",
  description: "",
  properties: ["pdf"],
  extension: "pdf",
  size: 1,
  modifiedDate: null,
  listing: "",
  position: 0,
  blockTitle: "",
  name: `${id}.pdf`,
  firstSeenAt: 0,
  removedAt: null,
  file: "local",
  downloadStartedAt: null,
  sha256: sha,
  bytes: 1,
  fileModifiedAt: 1,
  fileListing: "",
  downloadedAt: 0,
  oversize: false,
  failures: 0,
  retryAt: 0,
  deletedAt: null,
});
const newVersion = { changedPages: [{ from: 2, to: 3 }], removedPages: 0, previousSha: "old", at: 5 };

describe("a sync whose reads time out (offline, evicted files)", () => {
  it("waits as long as ever after a file that was gone when read: only one whose bytes didn't come cuts the others short", async () => {
    const cloud = memoryCloud();
    const phone = await device(11);
    for (const device of ["dPad", "dMac"]) cloud.put(device, STATE_FILE, encodeStateFile(device, []).text);
    const waits: number[] = [];
    const base = cloud.backend({ missing: (file) => file.device === "dPad" });
    const backend = {
      ...base,
      read: (file: Parameters<typeof base.read>[0], ms: number) => (waits.push(ms), base.read(file, ms)),
    };
    await runSync(phone, backend);
    expect(waits).toEqual([20_000, 20_000]);
  });

  it("waits 20 s at most for one file, also in a background task with more time left", async () => {
    const cloud = memoryCloud();
    const phone = await device(11);
    cloud.put("dPad", STATE_FILE, encodeStateFile("dPad", []).text);
    const waits: number[] = [];
    const base = cloud.backend();
    const backend = {
      ...base,
      read: (file: Parameters<typeof base.read>[0], ms: number) => (waits.push(ms), base.read(file, ms)),
    };
    await runSync(phone, backend, T0 + 10 * MIN);
    expect(waits).toEqual([20_000]);
  });

  it("waits for one file at most: after a read whose bytes didn't come, the others are read only if they are here", async () => {
    const cloud = memoryCloud();
    const phone = await device(11);
    const row = (device: string): SyncRow => ({
      kind: "todo",
      key: `${device}1`,
      value: JSON.stringify({ id: `${device}1`, text: device, done: false, position: 0 }),
      t: T0,
      device,
      deleted: false,
    });
    for (const device of ["dPad", "dMac", "dTab"])
      cloud.put(device, STATE_FILE, encodeStateFile(device, [row(device)]).text);
    const waits: number[] = [];
    let offline = true;
    const base = cloud.backend({ pending: (file) => offline && file.device !== "dTab" });
    const backend = {
      ...base,
      read: (file: Parameters<typeof base.read>[0], ms: number) => (waits.push(ms), base.read(file, ms)),
    };
    await runSync(phone, backend);
    expect([waits, phone.user.todos.map((one) => one.text)]).toEqual([[20_000, 1, 1], ["dTab"]]);
    // The next sync, online, waits for each again: the iPad's, the Mac's and its own, written in the first.
    offline = false;
    waits.length = 0;
    await runSync(phone, backend);
    expect([waits, phone.user.todos.map((one) => one.text).sort()]).toEqual([
      [20_000, 20_000, 20_000],
      ["dMac", "dPad", "dTab"],
    ]);
  });
});

describe("document acknowledgments between devices", () => {
  it("make a file read on one device read on the other, and leave each device's own new-version flag", async () => {
    const cloud = memoryCloud();
    const [phone, ipad] = [await device(11), await device(29)];
    for (const rt of [phone, ipad]) {
      await rt.documentStore.putDocument(document("1001", "a"));
      await rt.documentStore.putState({ id: "1001", seenAt: 1, seenSha: "old", newVersion, updatedAt: 1 });
    }
    // The phone has an older version of the second file than the iPad, which the student opened there.
    await phone.documentStore.putDocument(document("1002", "v1"));
    await ipad.documentStore.putDocument(document("1002", "v2"));
    await phone.documentStore.putState({ id: "1002", seenAt: null, seenSha: null, newVersion, updatedAt: 1 });
    await markSeen(phone.documentStore, ["1001"], clock);
    await markSeen(ipad.documentStore, ["1002"], clock);
    for (const rt of [phone, ipad, phone]) expect(await runSync(rt, cloud.backend())).toMatchObject({ kind: "synced" });
    const state = async (rt: Runtime, id: string) => {
      const row = await rt.documentStore.state(id);
      return [row?.seenAt, row?.seenSha, row?.newVersion !== null];
    };
    expect(await state(ipad, "1001")).toEqual([T0, "a", false]);
    // Read on the iPad at v2: the phone shows it read, and keeps its own flag until it has v2 too.
    expect(await state(phone, "1002")).toEqual([T0, "v2", true]);
    expect([...cloud.files.keys()].every((path) => path.endsWith("/state.json"))).toBe(true);
  });

  it("stamp one made after a merged one later, also when the other device's clock is ahead", async () => {
    const cloud = memoryCloud();
    const phone = await device(11);
    await phone.documentStore.putDocument(document("1002", "v2"));
    // The iPad, its clock five minutes ahead, acknowledged the second version.
    const ahead: SyncRow = {
      kind: "documentSeen",
      key: "1002",
      value: JSON.stringify({ seenAt: T0 + 5 * MIN, seenSha: "v2" }),
      t: T0 + 5 * MIN,
      device: "dPad",
      deleted: false,
    };
    cloud.put("dPad", STATE_FILE, encodeStateFile("dPad", [ahead]).text);
    await runSync(phone, cloud.backend());
    // Then a third version comes to the phone, and the student opens it there.
    await phone.documentStore.putDocument(document("1002", "v3"));
    await markSeen(phone.documentStore, ["1002"], clock);
    const mine = phone.documentStore.seenRows().find((row) => row.key === "1002");
    expect([mine?.device, JSON.parse(mine?.value ?? "{}").seenSha]).toEqual([phone.device.deviceId, "v3"]);
    expect(mine?.t).toBeGreaterThan(ahead.t);
  });

  it("never take an older one over a newer one, also of a file this device doesn't list yet", async () => {
    const cloud = memoryCloud();
    const phone = await device(11);
    await phone.documentStore.putDocument(document("1002", "v2"));
    const seen = (key: string, by: string, t: number, seenSha: string): SyncRow => ({
      kind: "documentSeen",
      key,
      value: JSON.stringify({ seenAt: t, seenSha }),
      t,
      device: by,
      deleted: false,
    });
    // The iPad acknowledged both files' second version; a device's file from before, with the first, comes only after.
    cloud.put(
      "dPad",
      STATE_FILE,
      encodeStateFile("dPad", [seen("1001", "dPad", T0 + MIN, "v2"), seen("1002", "dPad", T0 + MIN, "v2")]).text,
    );
    await runSync(phone, cloud.backend());
    cloud.put(
      "dMac",
      STATE_FILE,
      encodeStateFile("dMac", [seen("1001", "dMac", T0, "v1"), seen("1002", "dMac", T0, "v1")]).text,
    );
    await runSync(phone, cloud.backend());
    await phone.documentStore.putDocument(document("1001", "v2"));
    expect(
      phone.documentStore
        .seenRows()
        .map((row) => [row.key, row.value, row.device])
        .sort(),
    ).toEqual([
      ["1001", JSON.stringify({ seenAt: T0 + MIN, seenSha: "v2" }), "dPad"],
      ["1002", JSON.stringify({ seenAt: T0 + MIN, seenSha: "v2" }), "dPad"],
    ]);
  });
});
