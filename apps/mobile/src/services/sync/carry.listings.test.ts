/**
 * Carrying against listings that don't show every file (`carry.ts`, docs/sync.md › Carrying), between two clouds in memory
 * (`testing/carryWorld.ts`). A carrier writes only copies, so no listing, behind, partial, at an older version or after the
 * carrier's marks went, makes it write over a device's own month file (Q3, P1, P1b, P2, P3); a listing that says it isn't
 * complete, on either cloud, licenses no write of a copy it left out; a complete one that lacks a folder's month gets a copy on
 * either cloud, iCloud too, so a lost folder's months come back there (case 9). What a listing behind can still do is replace a
 * copy it hides (R1, › Limits), shown here as the gap it is.
 */
import { afterEach, describe, expect, it } from "vitest";
import { encodeEventFile, encodeStateFile, STATE_FILE } from "@studium-autopilot/core";
import type { SyncKey } from "../../data/deviceRepo";
import type { SyncBackend, SyncFile } from "./backend";
import { memoryCloud, type DeviceConditions } from "./memoryCloud";
import { runSync, setSync } from "./runSync";
import { ANDROID, carries, clock, closeWorlds, COPY, counted, held, HOUR, ids, NAME, PAD, rate, world, type World } from "./testing/carryWorld";

afterEach(closeWorlds);

const PHONE = "dPhone0000002";

/** One sync of the carrier through one cloud, as that cloud's `conditions` say. */
async function syncThrough(w: World, key: SyncKey, conditions: Partial<DeviceConditions> = {}): Promise<void> {
  if (key === "sync") await runSync(w.rt, w.icloud.backend(conditions));
  else {
    w.relayConditions = conditions;
    await runSync(w.rt, counted(w), null, "relay");
    w.relayConditions = {};
  }
}

const version = (w: World, device: string, name = NAME) => w.icloud.files.get(`${device}/${name}`)?.version;
const both = (device: string) => [rate(device, 1).id, rate(device, 5).id];

const CLOUDS = [
  // The relay's listings are complete in production (`services/relay/listing.ts`); a partial one is what the rule is held to.
  { cloud: "the relay", key: "relay", home: "sync", folder: PAD },
  // iCloud's listing is partial when its own query took too long and what the folder holds came instead.
  { cloud: "iCloud", key: "sync", home: "relay", folder: ANDROID },
] as const;

describe.each(CLOUDS)("rule 4 on $cloud", ({ key, home, folder }) => {
  const at = (w: World, which: SyncKey) => (which === "sync" ? w.icloud : w.relay);

  it("only on a complete listing: a copy a listing that isn't complete left out is never written over", async () => {
    const w = await world([]);
    // The folder's own device writes the other cloud, where the carrier reads rating 1. Another carrier's copy here holds 5 too:
    // it read the folder's file after this one did. This cloud's listing leaves the copy out.
    at(w, home).put(folder, STATE_FILE, encodeStateFile(folder, []).text);
    at(w, home).put(folder, NAME, encodeEventFile([rate(folder, 1)]));
    at(w, key).put(folder, COPY, encodeEventFile([rate(folder, 1), rate(folder, 5)]));
    const before = at(w, key).files.get(`${folder}/${COPY}`)?.version;
    await syncThrough(w, home);
    await syncThrough(w, key, { unlisted: (file) => file.device === folder });
    expect(ids(at(w, key), folder, COPY)).toEqual(both(folder));
    expect([at(w, key).files.get(`${folder}/${COPY}`)?.version, carries(w)]).toEqual([before, []]);
  });

  it("on a complete listing that lacks the folder's month, own file and copy: the copy, at once", async () => {
    const w = await world([]);
    at(w, home).put(folder, STATE_FILE, encodeStateFile(folder, []).text);
    at(w, home).put(folder, NAME, encodeEventFile([rate(folder, 1)]));
    await syncThrough(w, home);
    await syncThrough(w, key);
    expect([ids(at(w, key), folder, COPY), ids(at(w, key), folder)]).toEqual([[rate(folder, 1).id], null]);
  });
});

describe("a device's own month file, on any iCloud listing a carrier on both can see", () => {
  const all = (device: string) => (file: SyncFile) => file.device === device;
  const month = (device: string) => (file: SyncFile) => file.device === device && file.name === NAME;
  // On the relay: an iCloud-only iPad's month only as a copy; an iPad that left the relay (its switch off, or Entfernen) or a
  // phone on both whose relay writes waited, as its own state file and month there, without its latest rating.
  const CASES = [
    { label: "Q3, an iCloud-only iPad", device: PAD, onRelay: "copy", behind: all(PAD) },
    { label: "P1, an iPad that left the relay", device: PAD, onRelay: "own", behind: all(PAD) },
    { label: "P1b, as P1 with its state file listed but not its month", device: PAD, onRelay: "own", behind: month(PAD) },
    { label: "P2, a phone on both whose relay writes waited", device: PHONE, onRelay: "own", behind: all(PHONE) },
  ] as const;

  it.each(CASES)("$label: stays at its version through three hours behind; caught up, both clouds hold every rating", async ({ device, onRelay, behind }) => {
    const w = await world([]);
    if (onRelay === "own") w.relay.put(device, STATE_FILE, encodeStateFile(device, []).text);
    w.relay.put(device, onRelay === "own" ? NAME : COPY, encodeEventFile([rate(device, 1)]));
    w.icloud.put(device, STATE_FILE, encodeStateFile(device, []).text);
    w.icloud.put(device, NAME, encodeEventFile([rate(device, 1), rate(device, 5)]));
    const own = version(w, device);
    await syncThrough(w, "relay");
    for (let sync = 0; sync < 3; sync++, clock.at += HOUR) {
      await syncThrough(w, "sync", { behind });
      expect([ids(w.icloud, device), version(w, device)]).toEqual([both(device), own]);
    }
    await syncThrough(w, "sync");
    await syncThrough(w, "relay");
    clock.at += HOUR;
    await syncThrough(w, "relay");
    expect([version(w, device), held(w.icloud, device), held(w.relay, device)]).toEqual([own, both(device), both(device)]);
    // On the relay its own file stays its own too: what it lacked went up as a copy.
    if (onRelay === "own") expect(ids(w.relay, device)).toEqual([rate(device, 1).id]);
  });

  it("P3: the carrier read the phone's iCloud state file, then signed in to another iCloud account and back, its listing behind", async () => {
    const w = await world([]);
    for (const cloud of [w.icloud, w.relay]) {
      cloud.put(PHONE, STATE_FILE, encodeStateFile(PHONE, []).text);
      cloud.put(PHONE, NAME, encodeEventFile([rate(PHONE, 1)]));
    }
    await w.sync();
    await runSync(w.rt, memoryCloud("icloud-2").backend());
    w.icloud.put(PHONE, NAME, encodeEventFile([rate(PHONE, 1), rate(PHONE, 5)]));
    const own = version(w, PHONE);
    for (let sync = 0; sync < 3; sync++, clock.at += HOUR) await syncThrough(w, "sync", { behind: all(PHONE) });
    expect([ids(w.icloud, PHONE), version(w, PHONE)]).toEqual([both(PHONE), own]);
  });

  it("a listing behind writes at most one copy beside it per folder and month, which then covers it", async () => {
    const w = await world([]);
    w.relay.put(PAD, COPY, encodeEventFile([rate(PAD, 1)]));
    w.icloud.put(PAD, NAME, encodeEventFile([rate(PAD, 1), rate(PAD, 5)]));
    await syncThrough(w, "relay");
    await syncThrough(w, "sync", { behind: all(PAD) });
    expect([...w.icloud.files.keys()].filter((path) => path.startsWith(`${PAD}/`)).sort()).toEqual([`${PAD}/${COPY}`, `${PAD}/${NAME}`]);
    await syncThrough(w, "sync");
    const copy = version(w, PAD, COPY);
    clock.at += HOUR;
    await syncThrough(w, "sync");
    await syncThrough(w, "sync");
    expect(version(w, PAD, COPY)).toBe(copy);
  });
});

describe("case 9 on iCloud alone: the student deleted the app's iCloud data, an iPad no longer in use", () => {
  it("its months come back as a copy at the carrier's next sync", async () => {
    const w = await world([]);
    await setSync(w.rt, "relay", { on: false });
    w.icloud.put(PAD, STATE_FILE, encodeStateFile(PAD, []).text);
    w.icloud.put(PAD, NAME, encodeEventFile([rate(PAD, 1), rate(PAD, 5)]));
    await syncThrough(w, "sync");
    for (const path of [...w.icloud.files.keys()]) w.icloud.remove(path.split("/")[0]!, path.split("/")[1]!);
    await syncThrough(w, "sync");
    expect([ids(w.icloud, PAD, COPY), ids(w.icloud)]).toEqual([both(PAD), null]);
  });
});

describe("R1, a named gap (docs/sync.md › Limits): a listing behind can replace a copy with what this carrier holds", () => {
  /** iCloud as `backend` lists it, `stale` changing what a listed file looks like. */
  const listedAs = (backend: SyncBackend, stale: (file: SyncFile) => SyncFile): SyncBackend => ({
    ...backend,
    list: async (since) => {
      const listing = await backend.list(since);
      return listing.kind === "listing" ? { ...listing, files: listing.files.map(stale) } : listing;
    },
  });

  it("a copy the listing can't see: written at once from what this carrier holds; the own files stay", async () => {
    const w = await world([]);
    w.relay.put(ANDROID, STATE_FILE, encodeStateFile(ANDROID, []).text);
    w.relay.put(ANDROID, NAME, encodeEventFile([rate(ANDROID, 1)]));
    // Another carrier read rating 5 of the Android's and put it in iCloud's copy, which this carrier's listing doesn't show.
    w.icloud.put(ANDROID, COPY, encodeEventFile([rate(ANDROID, 1), rate(ANDROID, 5)]));
    await syncThrough(w, "relay");
    await syncThrough(w, "sync", { behind: (file) => file.device === ANDROID });
    expect([ids(w.icloud, ANDROID, COPY), ids(w.relay, ANDROID)]).toEqual([[rate(ANDROID, 1).id], [rate(ANDROID, 1).id]]);
  });

  it("a copy listed at an older version than the cloud holds (R-D): rule 2 writes what this carrier holds over it", async () => {
    const w = await world([]);
    w.relay.put(ANDROID, STATE_FILE, encodeStateFile(ANDROID, []).text);
    w.relay.put(ANDROID, NAME, encodeEventFile([rate(ANDROID, 1)]));
    w.icloud.put(ANDROID, COPY, encodeEventFile([rate(ANDROID, 1)]));
    await w.sync();
    await syncThrough(w, "sync");
    const old = String(version(w, ANDROID, COPY));
    // Another carrier adds rating 9 to the copy; this carrier's H grows by 2; its listing shows the copy at the version it read.
    w.icloud.put(ANDROID, COPY, encodeEventFile([rate(ANDROID, 1), rate(ANDROID, 9)]));
    w.relay.put(ANDROID, NAME, encodeEventFile([rate(ANDROID, 1), rate(ANDROID, 2)]));
    await syncThrough(w, "relay");
    const stale = (file: SyncFile) => (file.device === ANDROID && file.name === COPY ? { ...file, version: old } : file);
    await runSync(w.rt, listedAs(w.icloud.backend(), stale));
    expect(ids(w.icloud, ANDROID, COPY)).toEqual([rate(ANDROID, 1).id, rate(ANDROID, 2).id]);
    expect(ids(w.icloud, ANDROID)).toBeNull();
  });
});
