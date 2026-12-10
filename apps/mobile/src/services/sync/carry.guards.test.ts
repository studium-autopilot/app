/**
 * Carrying's guards (`carry.ts`, docs/sync.md › Carrying) between two clouds in memory (`testing/carryWorld.ts`): nothing while the
 * space has one device, a folder's own device first, the day's carries where writes count, a lack each guard holds back kept and
 * written once it allows (U1, U2, S1), never over a copy whose entry can't say it held nothing beyond H (L1), a refusal that ends
 * carrying; and an own file and a copy that hold H only together, which a later growth of H still reaches (N1, N2).
 */
import { afterEach, describe, expect, it } from "vitest";
import { encodeEventFile, encodeStateFile, eventFileName } from "@studium-autopilot/core";
import { CARRY_WRITES_A_DAY, CURRENT_CARRIES_A_DAY } from "./carry";
import { runSync } from "./runSync";
import { carries, clock, closeWorlds, COPY, counted, held, HOUR, ids, NAME, PAD, rate, world } from "./testing/carryWorld";

const DAY = 24 * HOUR;
const copyOf = (month: string) => `carried-${month}.jsonl`;

const OLD_MONTHS = [[2, "2026-01"], [3, "2026-02"]] as const;

afterEach(closeWorlds);

describe("guards", () => {
  it("nothing while the space has one device; once a second joins, the lack is written", async () => {
    const w = await world([rate(PAD, 1)], 1);
    await w.sync();
    expect(carries(w)).toEqual([]);
    // A join changes what the listing shows: its number rises.
    w.relayDevices = 2;
    w.relay.put("dJoined000001", "state.json", encodeStateFile("dJoined000001", []).text);
    await w.sync();
    expect(carries(w)).toEqual([`PUT ${PAD}/${COPY}`]);
  });

  it("a folder whose own device writes there: its lack waits an hour for it", async () => {
    const w = await world();
    w.relay.put(PAD, "state.json", encodeStateFile(PAD, []).text);
    await w.sync();
    clock.at += HOUR - 1;
    await w.sync();
    expect(carries(w)).toEqual([]);
    clock.at += 1;
    await w.sync();
    expect(carries(w)).toEqual([`PUT ${PAD}/${COPY}`]);
  });

  it("U1: an own file read whole lacking a rating, in a folder whose device writes there: kept through its hour, then a copy beside it", async () => {
    // P1 on the relay: the iPad left it, its `state.json` and own file [1] stay there; its iCloud file holds [1, 5]. The relay file
    // never changes again, so nothing reads it again: the lack the first read found is what the copy waits on.
    const w = await world([rate(PAD, 1), rate(PAD, 5)]);
    w.relay.put(PAD, "state.json", encodeStateFile(PAD, []).text);
    w.relay.put(PAD, NAME, encodeEventFile([rate(PAD, 1)]));
    await w.sync();
    clock.at += HOUR - 1;
    await w.sync();
    expect(carries(w)).toEqual([]);
    clock.at += 1;
    await w.sync();
    expect([carries(w), ids(w.relay), ids(w.relay, PAD, COPY)]).toEqual([[`PUT ${PAD}/${COPY}`], [rate(PAD, 1).id], [rate(PAD, 1).id, rate(PAD, 5).id]]);
    expect(w.sent.filter((one) => one === `GET ${PAD}/${NAME}`)).toHaveLength(1);
  });

  it("U2: copies read whole lacking a rating, past the day's carries: each kept and written on a later day", async () => {
    const w = await world([]);
    const [, month] = OLD_MONTHS[1];
    const folders = Array.from({ length: CARRY_WRITES_A_DAY + 1 }, (_, at) => `dFolder0000${at}`);
    const t = Date.parse(`${month}-10T10:00:00Z`);
    for (const folder of folders) {
      w.icloud.put(folder, eventFileName(month), encodeEventFile([rate(folder, 1, t), rate(folder, 2, t + 1)]));
      w.relay.put(folder, copyOf(month), encodeEventFile([rate(folder, 1, t)]));
    }
    await w.sync();
    expect(carries(w)).toHaveLength(CARRY_WRITES_A_DAY);
    clock.at += 24 * HOUR;
    await w.sync();
    expect(carries(w)).toHaveLength(folders.length);
    for (const folder of folders) expect(ids(w.relay, folder, copyOf(month))).toEqual([rate(folder, 1, t).id, rate(folder, 2, t + 1).id]);
    // Each copy was read once: the lack held back was kept, not found again.
    expect(w.sent.filter((one) => one.startsWith("GET dFolder") && one.endsWith(copyOf(month)))).toHaveLength(folders.length);
  });

  it("S1: a lack the current month's spacing holds back (another carrier rewrote the copy within the hour without the newest rating): kept, written once the hour passed", async () => {
    const w = await world([rate(PAD, 1)]);
    await w.sync();
    expect(carries(w)).toEqual([`PUT ${PAD}/${COPY}`]);
    clock.at += 10 * 60_000;
    // The iPad rates 2 on iCloud; another carrier, which never had 2, rewrites the relay's copy (two carriers of one path).
    w.icloud.put(PAD, NAME, encodeEventFile([rate(PAD, 1), rate(PAD, 2, clock.at - 60_000)]));
    w.relay.put(PAD, COPY, encodeEventFile([rate(PAD, 1)]));
    await w.sync();
    expect(carries(w)).toHaveLength(1);
    for (const step of [HOUR, HOUR, DAY, 40 * DAY]) {
      clock.at += step;
      await w.sync();
    }
    expect([carries(w), ids(w.relay, PAD, COPY)]).toEqual([[`PUT ${PAD}/${COPY}`, `PUT ${PAD}/${COPY}`], [rate(PAD, 1).id, rate(PAD, 2).id]]);
  });

  it("S1b: the same, written at the first sync past the hour, the rewritten copy read once", async () => {
    const w = await world([rate(PAD, 1)]);
    await w.sync();
    clock.at += 10 * 60_000;
    w.icloud.put(PAD, NAME, encodeEventFile([rate(PAD, 1), rate(PAD, 2, clock.at - 60_000)]));
    w.relay.put(PAD, COPY, encodeEventFile([rate(PAD, 1)]));
    await w.sync();
    clock.at += 40 * 60_000;
    await w.sync();
    expect(carries(w)).toHaveLength(1);
    const read = w.sent.length;
    clock.at += 20 * 60_000;
    await w.sync();
    expect([w.sent.slice(read).filter((one) => one.includes(`${PAD}/`)), ids(w.relay, PAD, COPY)]).toEqual([[`PUT ${PAD}/${COPY}`], [rate(PAD, 1).id, rate(PAD, 2).id]]);
    expect(w.sent.filter((one) => one === `GET ${PAD}/${COPY}`)).toHaveLength(1);
  });

  it("L1: a kept lack whose copy holds an event beyond H (unlicensed): the copy is read again before it is written, and keeps its own lines", async () => {
    const OTHER = "dOther0000001";
    const w = await world([rate(PAD, 1), rate(PAD, 2)]);
    // 7 is the iPad's, but this carrier first takes it through another folder's file, so H (by source) lacks it.
    w.icloud.put(OTHER, NAME, encodeEventFile([rate(PAD, 7)]));
    w.relay.put(PAD, "state.json", encodeStateFile(PAD, []).text);
    w.relay.put(PAD, COPY, encodeEventFile([rate(PAD, 1), rate(PAD, 7)]));
    await w.sync();
    for (const step of [HOUR, HOUR, HOUR, DAY]) {
      clock.at += step;
      await w.sync();
    }
    expect(w.sent.filter((one) => one.startsWith(`PUT ${PAD}/`))).toEqual([`PUT ${PAD}/${COPY}`]);
    expect(ids(w.relay, PAD, COPY)).toEqual(expect.arrayContaining([1, 2, 7].map((seq) => rate(PAD, seq).id)));
    // Read whole lacking 2, then once more: its entry can't say the copy held nothing beyond H.
    expect(w.sent.filter((one) => one === `GET ${PAD}/${COPY}`)).toHaveLength(2);
  });

  it("R-A: a folder whose own device writes there: every write waits an hour for it, not only a lack (its relay 10 minutes behind its iCloud, 6 sessions: no carry PUT)", async () => {
    // A phone on both writes iCloud at once and the relay up to 15 minutes later (`RELAY_TIMING`); this device syncs in between.
    const w = await world([]);
    const PHONE = "dPhone0000002";
    for (const cloud of [w.icloud, w.relay]) {
      cloud.put(PHONE, "state.json", encodeStateFile(PHONE, []).text);
      cloud.put(PHONE, NAME, encodeEventFile([rate(PHONE, 1)]));
    }
    await w.sync();
    for (let session = 2; session < 8; session++) {
      clock.at += 2 * HOUR;
      const events = Array.from({ length: session }, (_, at) => rate(PHONE, at + 1, clock.at - 2 * HOUR + at));
      w.icloud.put(PHONE, NAME, encodeEventFile(events));
      await w.sync();
      clock.at += 10 * 60_000;
      w.relay.put(PHONE, NAME, encodeEventFile(events));
      await w.sync();
    }
    expect(carries(w)).toEqual([]);
    expect([...w.relay.files.keys()].filter((path) => path.startsWith(`${PHONE}/`)).sort()).toEqual([`${PHONE}/${NAME}`, `${PHONE}/state.json`]);
  });

  it(`where writes count: ${CARRY_WRITES_A_DAY} a Berlin day, current months at most ${CURRENT_CARRIES_A_DAY} of them and each once an hour`, async () => {
    const w = await world([]);
    const folders = Array.from({ length: 6 }, (_, at) => `dFolder0000${at}`);
    for (const folder of folders) {
      w.icloud.put(folder, NAME, encodeEventFile([rate(folder, 1)]));
      for (const [seq, month] of OLD_MONTHS) w.icloud.put(folder, eventFileName(month), encodeEventFile([rate(folder, seq, Date.parse(`${month}-10T10:00:00Z`))]));
    }
    const days: { all: number; current: number }[] = [];
    for (let day = 0; day < 4; day++, clock.at += 24 * HOUR) {
      const before = w.sent.length;
      // Two syncs an hour apart, the first folder's current month growing in between.
      await w.sync();
      w.icloud.put(folders[0]!, NAME, encodeEventFile([rate(folders[0]!, 1), ...Array.from({ length: day + 1 }, (_, at) => rate(folders[0]!, 10 + at))]));
      clock.at += HOUR;
      await w.sync();
      clock.at -= HOUR;
      const today = carries({ ...w, sent: w.sent.slice(before) });
      days.push({ all: today.length, current: today.filter((one) => one.endsWith(COPY)).length });
    }
    expect(days[0]).toEqual({ all: CARRY_WRITES_A_DAY, current: CURRENT_CARRIES_A_DAY });
    for (const day of days) expect([day.all <= CARRY_WRITES_A_DAY, day.current <= CURRENT_CARRIES_A_DAY]).toEqual([true, true]);
    // Every file got there within the days, the backfill at least 4 a day.
    for (const folder of folders) {
      for (const [seq, month] of OLD_MONTHS) expect(ids(w.relay, folder, copyOf(month))).toEqual([rate(folder, seq).id]);
      expect(ids(w.relay, folder, COPY)?.length).toBe(folder === folders[0] ? 5 : 1);
      expect([NAME, ...OLD_MONTHS.map(([, month]) => eventFileName(month))].map((name) => ids(w.relay, folder, name))).toEqual([null, null, null]);
    }
  });

  it("a refusal ends carrying for the sync and is its problem", async () => {
    const w = await world();
    w.icloud.put("dOther0000001", NAME, encodeEventFile([rate("dOther0000001", 1)]));
    await runSync(w.rt, w.icloud.backend());
    await runSync(w.rt, counted(w), null, "relay");
    w.relay.remove(PAD, COPY);
    w.relay.remove("dOther0000001", COPY);
    w.relayConditions.refused = () => "writes-paused";
    clock.at += 2 * HOUR;
    w.sent.length = 0;
    await w.sync();
    expect(carries(w)).toHaveLength(1);
    expect(w.rt.device.relay.problem).toBe("writes-paused");
  });
});

describe("an own file and a copy that hold H only together", () => {
  // One folder's own file and copy that don't nest (one id on two devices, or a rename) and the carrier that wrote the copy gone:
  // neither file changes again, so the pair's entry is all that brings a growth of H to the relay.
  for (const owner of [false, true]) {
    it(`N1: own file [1, 2] and copy [1, 3] on the relay${owner ? ", its state.json listed" : ""}; the iPad rates 4 on iCloud: a copy of H once ${owner ? "its hour passed" : "it grew"}`, async () => {
      const w = await world([rate(PAD, 1), rate(PAD, 2), rate(PAD, 3)]);
      if (owner) w.relay.put(PAD, "state.json", encodeStateFile(PAD, []).text);
      w.relay.put(PAD, NAME, encodeEventFile([rate(PAD, 1), rate(PAD, 2)]));
      w.relay.put(PAD, COPY, encodeEventFile([rate(PAD, 1), rate(PAD, 3)]));
      await w.sync();
      // Held together: nothing written, and nothing read again while nothing lacks.
      const read = w.sent.length;
      clock.at += 5 * 60_000;
      await w.sync();
      expect([carries(w), w.sent.slice(read)]).toEqual([[], []]);
      clock.at += 5 * 60_000;
      w.icloud.put(PAD, NAME, encodeEventFile([rate(PAD, 1), rate(PAD, 2), rate(PAD, 3), rate(PAD, 4, clock.at - 60_000)]));
      await w.sync();
      if (owner) {
        expect(carries(w)).toEqual([]);
        clock.at += HOUR;
        await w.sync();
      }
      expect(carries(w)).toEqual([`PUT ${PAD}/${COPY}`]);
      expect([ids(w.relay), held(w.relay)]).toEqual([[rate(PAD, 1).id, rate(PAD, 2).id], [1, 2, 3, 4].map((seq) => rate(PAD, seq).id).sort()]);
      // Written from the entry: neither file read again.
      expect(w.sent.filter((one) => one === `GET ${PAD}/${NAME}` || one === `GET ${PAD}/${COPY}`)).toHaveLength(2);
    });
  }

  it("N2: the same in a past month: the growth reaches the relay at the next sync, not never", async () => {
    const w = await world([]);
    const [, month] = OLD_MONTHS[1];
    const [name, copy] = [eventFileName(month), copyOf(month)];
    const t = Date.parse(`${month}-10T10:00:00Z`);
    w.icloud.put(PAD, name, encodeEventFile([rate(PAD, 1, t), rate(PAD, 2, t + 1), rate(PAD, 3, t + 2)]));
    w.relay.put(PAD, name, encodeEventFile([rate(PAD, 1, t), rate(PAD, 2, t + 1)]));
    w.relay.put(PAD, copy, encodeEventFile([rate(PAD, 1, t), rate(PAD, 3, t + 2)]));
    await w.sync();
    expect(carries(w)).toEqual([]);
    // H grows through iCloud (an old month's undo, a twin's late file): the iPad's iCloud file gains 4.
    w.icloud.put(PAD, name, encodeEventFile([rate(PAD, 1, t), rate(PAD, 2, t + 1), rate(PAD, 3, t + 2), rate(PAD, 4, t + 3)]));
    clock.at += DAY;
    await w.sync();
    expect(carries(w)).toEqual([`PUT ${PAD}/${copy}`]);
    expect([ids(w.relay, PAD, name), ids(w.relay, PAD, copy)]).toEqual([[rate(PAD, 1, t).id, rate(PAD, 2, t).id], [1, 2, 3, 4].map((seq) => rate(PAD, seq, t).id)]);
  });

  it("N3: the copy holds 7 beyond H, which this carrier got through another folder; H grows: the copy is read again and keeps 7", async () => {
    const OTHER = "dOther0000001";
    const w = await world([rate(PAD, 1), rate(PAD, 2), rate(PAD, 3)]);
    w.icloud.put(OTHER, NAME, encodeEventFile([rate(PAD, 7)]));
    w.relay.put(PAD, NAME, encodeEventFile([rate(PAD, 1), rate(PAD, 2)]));
    w.relay.put(PAD, COPY, encodeEventFile([rate(PAD, 1), rate(PAD, 3), rate(PAD, 7)]));
    await w.sync();
    expect(carries(w).filter((one) => one.includes(PAD))).toEqual([]);
    clock.at += 5 * 60_000;
    w.icloud.put(PAD, NAME, encodeEventFile([1, 2, 3].map((seq) => rate(PAD, seq)).concat(rate(PAD, 4, clock.at - 60_000))));
    for (const step of [0, HOUR, HOUR, DAY]) {
      clock.at += step;
      await w.sync();
    }
    expect(ids(w.relay, PAD, COPY)).toEqual(expect.arrayContaining([1, 2, 3, 4, 7].map((seq) => rate(PAD, seq).id)));
    expect(w.sent.filter((one) => one === `PUT ${PAD}/${NAME}`)).toEqual([]);
  });
});
