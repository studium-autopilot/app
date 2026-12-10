/**
 * Carrying's rules (`carry.ts`, docs/sync.md › Carrying) between two clouds in memory (`testing/carryWorld.ts`): a carrier writes
 * only its copy (`COPY`) of another folder's month, never the folder's own file (`NAME`); each rule writes a copy only on what a
 * read found in the folder's files, a read that wasn't whole writes nothing, and what the carrier knew of the files goes with the
 * read marks. The guards that hold a write back are in `carry.guards.test.ts`, the listings in `carry.listings.test.ts`.
 */
import { afterEach, describe, expect, it } from "vitest";
import { decodeEventFile, encodeEventFile, encodeStateFile } from "@studium-autopilot/core";
import { memoryCloud } from "./memoryCloud";
import { runSync, setSync } from "./runSync";
import { markOf } from "./syncFiles";
import { ANDROID, carries, clock, closeWorlds, COPY, counted, held, HOUR, ids, NAME, PAD, rate, world } from "./testing/carryWorld";

afterEach(closeWorlds);

describe("carrying another device's month file", () => {
  it("rule 4: writes its copy where a complete listing lacks the folder's month, once; the next syncs neither read nor write it", async () => {
    const w = await world();
    await w.sync();
    expect([ids(w.relay, PAD, COPY), ids(w.relay)]).toEqual([[rate(PAD, 1).id], null]);
    expect(carries(w)).toEqual([`PUT ${PAD}/${COPY}`]);
    const mark = markOf({ device: PAD, name: COPY });
    expect(w.rt.device.relay.carried?.[mark]).toEqual({ version: w.rt.device.relay.read[mark], count: 1, licensed: true });
    w.sent.length = 0;
    await w.sync();
    expect(w.sent.filter((one) => one.includes(PAD))).toEqual([]);
  });

  it("rule 1: a copy read whole that lacks some of what this device holds gets the union, its own line kept on an id both hold", async () => {
    const w = await world([rate(PAD, 1), rate(PAD, 2)]);
    // Another carrier's copy holds event 1 with another duration than iCloud's, and an event this device doesn't hold.
    w.relay.put(PAD, COPY, encodeEventFile([rate(PAD, 1, clock.at - HOUR, 2000), rate(PAD, 3)]));
    await w.sync();
    const file = decodeEventFile(w.relay.files.get(`${PAD}/${COPY}`)!.text);
    expect(file.kind === "ok" ? file.events : null).toEqual([rate(PAD, 1, clock.at - HOUR, 2000), rate(PAD, 2), rate(PAD, 3)]);
    expect(w.sent.filter((one) => one.includes(PAD))).toEqual([`GET ${PAD}/${COPY}`, `PUT ${PAD}/${COPY}`]);
  });

  it("an own file read whole that lacks some of what this device holds stays as it is: the copy beside it gets what this device holds", async () => {
    // The iPad on both, its relay write not there yet: its own relay file lacks event 2.
    const w = await world([rate(PAD, 1), rate(PAD, 2)]);
    w.relay.put(PAD, NAME, encodeEventFile([rate(PAD, 1), rate(PAD, 3)]));
    const own = w.relay.files.get(`${PAD}/${NAME}`)!.version;
    await w.sync();
    expect(w.relay.files.get(`${PAD}/${NAME}`)!.version).toBe(own);
    expect(ids(w.relay, PAD, COPY)).toEqual([rate(PAD, 1).id, rate(PAD, 2).id, rate(PAD, 3).id]);
    expect(held(w.relay)).toEqual([1, 2, 3].map((seq) => rate(PAD, seq).id));
  });

  it("an own file and a copy read whole that hold all of it together: nothing written", async () => {
    const w = await world([rate(PAD, 1), rate(PAD, 2)]);
    w.relay.put(PAD, NAME, encodeEventFile([rate(PAD, 1)]));
    w.relay.put(PAD, COPY, encodeEventFile([rate(PAD, 2)]));
    await w.sync();
    clock.at += 2 * HOUR;
    await w.sync();
    expect(carries(w)).toEqual([]);
  });

  it("rule 2: a copy unchanged since it held everything gets what this device holds once it grew, without being read again", async () => {
    const w = await world();
    await w.sync();
    clock.at += 2 * HOUR;
    w.icloud.put(PAD, NAME, encodeEventFile([rate(PAD, 1), rate(PAD, 2)]));
    w.sent.length = 0;
    await w.sync();
    expect(w.sent.filter((one) => one.includes(PAD))).toEqual([`PUT ${PAD}/${COPY}`]);
    expect([ids(w.relay, PAD, COPY), ids(w.relay)]).toEqual([[rate(PAD, 1).id, rate(PAD, 2).id], null]);
  });

  it("an own file unchanged since it held everything, once what this device holds grew: a copy beside it, the own file as it is", async () => {
    const w = await world();
    w.relay.put(PAD, NAME, encodeEventFile([rate(PAD, 1)]));
    await w.sync();
    const own = w.relay.files.get(`${PAD}/${NAME}`)!.version;
    clock.at += 2 * HOUR;
    w.icloud.put(PAD, NAME, encodeEventFile([rate(PAD, 1), rate(PAD, 2)]));
    w.sent.length = 0;
    await w.sync();
    expect(w.sent.filter((one) => one.includes(PAD))).toEqual([`PUT ${PAD}/${COPY}`]);
    expect([w.relay.files.get(`${PAD}/${NAME}`)!.version, ids(w.relay, PAD, COPY)]).toEqual([own, [rate(PAD, 1).id, rate(PAD, 2).id]]);
  });

  it("never writes a file listed but not read in this sync (cut at the sync's time) that it holds no whole read of", async () => {
    const w = await world();
    w.relay.put(PAD, COPY, encodeEventFile([rate(PAD, 3)]));
    await w.sync({ until: clock.at });
    expect(w.sent).toEqual([]);
    expect(ids(w.relay, PAD, COPY)).toEqual([rate(PAD, 3).id]);
  });

  it("an older app (carry off) writes no other device's file", async () => {
    const w = await world();
    await w.sync({ carry: false });
    expect([ids(w.relay), ids(w.relay, PAD, COPY)]).toEqual([null, null]);
  });

  it("a device on one backend whose files are all listed writes no other device's file", async () => {
    const w = await world();
    await setSync(w.rt, "relay", { on: false });
    for (let round = 0; round < 3; round++) await w.sync();
    expect([...w.icloud.files.keys()].filter((path) => !path.startsWith(`${w.rt.device.deviceId}/`))).toEqual([`${PAD}/${NAME}`]);
    expect(w.sent).toEqual([]);
  });
});

describe("a missing version never matches (R3)", () => {
  it("an iCloud carry answered without a version, then another carrier rewrites the evicted copy: no write without a read", async () => {
    const w = await world([]);
    // The Android writes the relay, so its folder's months reach iCloud as carriers' copies alone (rule 4).
    w.relay.put(ANDROID, "state.json", encodeStateFile(ANDROID, []).text);
    w.relay.put(ANDROID, NAME, encodeEventFile([rate(ANDROID, 1)]));
    await w.sync();
    await w.sync();
    expect([ids(w.icloud, ANDROID, COPY), ids(w.icloud, ANDROID)]).toEqual([[rate(ANDROID, 1).id], null]);
    expect(w.rt.device.sync.carried?.[markOf({ device: ANDROID, name: COPY })]).toBeUndefined();
    // Another carrier rewrites the copy with an event this one lacks; it is listed without a version (evicted).
    w.icloud.put(ANDROID, COPY, encodeEventFile([rate(ANDROID, 1), rate(ANDROID, 3)]));
    w.relay.put(ANDROID, NAME, encodeEventFile([rate(ANDROID, 1), rate(ANDROID, 2)]));
    const evicted = w.icloud.backend({ versionless: (file) => file.device === ANDROID, pending: (file) => file.device === ANDROID });
    await runSync(w.rt, counted(w), null, "relay");
    await runSync(w.rt, evicted);
    expect(ids(w.icloud, ANDROID, COPY)).toEqual([rate(ANDROID, 1).id, rate(ANDROID, 3).id]);
    await runSync(w.rt, w.icloud.backend());
    expect(ids(w.icloud, ANDROID, COPY)).toEqual([1, 2, 3].map((seq) => rate(ANDROID, seq).id));
  });

  it("an own file listed without a version: its entry from a whole read doesn't match, so no copy goes beside the owner's rewrite", async () => {
    const w = await world();
    const mark = markOf({ device: PAD, name: NAME });
    await w.sync();
    expect(w.rt.device.sync.carried?.[mark]).toEqual({ version: w.rt.device.sync.read[mark], count: 1, licensed: true });
    // H grows from another carrier's relay copy; the iPad rewrites its iCloud file with an event this device lacks, listed without
    // a version (evicted).
    w.relay.put(PAD, COPY, encodeEventFile([rate(PAD, 1), rate(PAD, 2)]));
    await runSync(w.rt, counted(w), null, "relay");
    w.icloud.put(PAD, NAME, encodeEventFile([rate(PAD, 1), rate(PAD, 3)]));
    clock.at += 2 * HOUR;
    await runSync(w.rt, w.icloud.backend({ versionless: (file) => file.device === PAD, pending: (file) => file.device === PAD }));
    expect([ids(w.icloud), ids(w.icloud, PAD, COPY)]).toEqual([[rate(PAD, 1).id, rate(PAD, 3).id], null]);
  });

  it("a new space after \"Alle Geräte trennen\" whose copy has the version a carried entry names: no write before a read", async () => {
    const w = await world();
    await w.sync();
    const mark = markOf({ device: PAD, name: COPY });
    const version = w.rt.device.relay.carried?.[mark]?.version;
    expect(version).toBeDefined();
    // The new space: the same path at the same version, holding an event the carrier lacks; its read doesn't come.
    w.relay = memoryCloud("space-2", { sequenced: true, skipEchoWrites: true });
    for (let filler = 1; filler < Number(version); filler++) w.relay.put("dFiller000001", `learning-2020-0${filler}.jsonl`, encodeEventFile([]));
    w.relay.put(PAD, COPY, encodeEventFile([rate(PAD, 9)]));
    expect(String(w.relay.files.get(`${PAD}/${COPY}`)?.version)).toBe(version);
    w.icloud.put(PAD, NAME, encodeEventFile([rate(PAD, 1), rate(PAD, 2)]));
    w.relayConditions.pending = (file) => file.device === PAD;
    await w.sync();
    expect(w.rt.device.relay.carried).toEqual({});
    expect(ids(w.relay, PAD, COPY)).toEqual([rate(PAD, 9).id]);
  });
});

describe("a file read in part (W1, R1)", () => {
  it("holds its folder and month back on every backend, kept per backend and read together, until a whole read there", async () => {
    const w = await world([]);
    const mark = markOf({ device: PAD, name: NAME });
    w.icloud.put(PAD, NAME, `${encodeEventFile([rate(PAD, 1)])}${JSON.stringify({ ...rate(PAD, 2), stars: 2 })}\n`);
    await w.sync();
    await w.sync();
    expect([w.rt.device.sync.notWhole, w.rt.device.relay.notWhole, ids(w.relay, PAD, COPY)]).toEqual([[mark], [], null]);
    // Another space for the relay: its marks go, iCloud's `notWhole` stays and still holds the folder and month back.
    w.relay = memoryCloud("space-2", { sequenced: true, skipEchoWrites: true });
    await w.sync();
    expect([w.rt.device.sync.notWhole, ids(w.relay, PAD, COPY)]).toEqual([[mark], null]);
    w.icloud.put(PAD, NAME, encodeEventFile([rate(PAD, 1), rate(PAD, 2), rate(PAD, 3)]));
    await w.sync();
    expect([w.rt.device.sync.notWhole, ids(w.relay, PAD, COPY)]).toEqual([[], [1, 2, 3].map((seq) => rate(PAD, seq).id)]);
  });
});

describe("the update to carrying, and another account", () => {
  it("seeds what each read file held: nothing read or written again, and a growth reads the file once before writing a copy", async () => {
    const w = await world();
    const mark = markOf({ device: PAD, name: NAME });
    await w.sync({ carry: false });
    w.relay.put(PAD, NAME, encodeEventFile([rate(PAD, 1), rate(PAD, 5)]));
    await w.sync({ carry: false });
    await setSync(w.rt, "relay", { carried: null });
    await setSync(w.rt, "sync", { carried: null, read: {} });
    w.sent.length = 0;
    await runSync(w.rt, counted(w), null, "relay");
    expect(w.sent).toEqual([]);
    expect(w.rt.device.relay.carried?.[mark]).toEqual({ version: w.rt.device.relay.read[mark], count: 2, licensed: false });
    w.icloud.put(PAD, NAME, encodeEventFile([rate(PAD, 1), rate(PAD, 2)]));
    await runSync(w.rt, w.icloud.backend());
    await runSync(w.rt, counted(w), null, "relay");
    expect(w.sent).toEqual([]);
    expect(w.rt.device.relay.read[mark]).toBeUndefined();
    await runSync(w.rt, counted(w), null, "relay");
    expect(w.sent).toEqual([`GET ${PAD}/${NAME}`, `PUT ${PAD}/${COPY}`]);
    expect([ids(w.relay), held(w.relay)]).toEqual([[1, 5].map((seq) => rate(PAD, seq).id), [1, 2, 5].map((seq) => rate(PAD, seq).id)]);
  });

  it("drops what it knew of the other devices' files with the read marks when the account changes", async () => {
    const w = await world();
    const [OTHER, OWNER] = ["dOther0000001", "dOwner0000001"];
    const marks = [OTHER, OWNER, PAD].map((device) => markOf({ device, name: NAME }));
    const copies = [OTHER, OWNER, PAD].map((device) => markOf({ device, name: COPY }));
    const entry = (mark: string) => ({ version: String(w.relay.files.get(mark)?.version), count: 1, licensed: true });
    // On the old space: one folder carried, one whose device writes there waiting for it, and the iPad's read in part (a line of
    // a kind this app skips).
    for (const device of [OTHER, OWNER]) w.icloud.put(device, NAME, encodeEventFile([rate(device, 1)]));
    w.relay.put(OWNER, "state.json", encodeStateFile(OWNER, []).text);
    w.relay.put(PAD, NAME, `${encodeEventFile([rate(PAD, 1)])}${JSON.stringify({ ...rate(PAD, 2), kind: "star" })}\n`);
    await w.sync();
    const old = w.rt.device.relay;
    expect([old.carried, old.carriedAt, old.lackingSince, old.notWhole]).toEqual([
      { [copies[0]!]: entry(copies[0]!) }, { [marks[0]!]: clock.at }, { [marks[1]!]: clock.at }, [marks[2]]]);
    // "Alle Geräte trennen" half an hour later: a new space, both other devices back in it, so their lacks wait. What carrying
    // knows there is the new files' alone.
    w.relay = memoryCloud("space-2", { sequenced: true, skipEchoWrites: true });
    for (const device of [OTHER, OWNER]) w.relay.put(device, "state.json", encodeStateFile(device, []).text);
    clock.at += HOUR / 2;
    await runSync(w.rt, counted(w), null, "relay");
    const { account, carried, notWhole, carriedAt, lackingSince } = w.rt.device.relay;
    expect({ account, carried, notWhole, carriedAt, lackingSince }).toEqual({
      account: "space-2", carried: { [copies[2]!]: entry(copies[2]!) }, notWhole: [], carriedAt: { [marks[2]!]: clock.at },
      lackingSince: { [marks[0]!]: clock.at, [marks[1]!]: clock.at } });
    // Read whole in iCloud, the iPad's month reaches the new space: what held it back on the old one went too.
    expect(ids(w.relay, PAD, COPY)).toEqual([rate(PAD, 1).id]);
  });
});
