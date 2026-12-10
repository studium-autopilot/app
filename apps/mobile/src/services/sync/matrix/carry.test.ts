/**
 * The cross-platform matrix, carrying (the design's §3.3, §5.10, §5.11 and §5.17): a heavy history whose iCloud-only iPad's
 * months the iPhone on both carries to the relay within its day's carries; a carried file lost on the relay and re-formed by the
 * next complete listing; an iPhone on both whose first iCloud listing is behind the iPad's files (new, or restored from a
 * backup), which leaves the iPad's own files as they are and writes at most one copy beside each month; the rename edge, an iCloud-only iPad renamed by a restore while the iPhone carries it; and
 * a file read in part, a line skipped or a field this app doesn't know, which no carrier writes over or copies (W1 b and c; W1 a,
 * a newer app's envelope, is in `oldApp.test.ts`). And what a fleet of every kind wrote, which `CARRY_FIXTURE=<file>` dumps for the
 * app before carrying to read in a worktree of its own (§5.13).
 */
import { writeFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { eventFileName, eventMonth, type LearningEvent } from "@studium-autopilot/core";
import { rateCard } from "../../learningLog";
import { CARRY_WRITES_A_DAY, CURRENT_CARRIES_A_DAY } from "../carry";
import { converge, days, edit } from "./testing/converge";
import { copiesOf, counted, icloudFiles, relayFiles, relayUsage } from "./testing/files";
import { fleet, type Device, type Fleet } from "./testing/fleet";
import { heavyHistory, logAsOwn } from "./testing/history";
import { gather, play } from "./testing/scenario";
import { runSync } from "../runSync";
import { markOf } from "../syncFiles";

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const MB = 1_000_000;

async function within<T>(body: (f: Fleet) => Promise<T>): Promise<T> {
  const f = await fleet();
  try {
    return await body(f);
  } finally {
    await f.close();
  }
}

/** The relay's PUTs since `from`. */
const puts = (f: Fleet, from: number) => f.world.sent.slice(from).filter((request) => request.method === "PUT").length;

const ids = async (device: Device) => (await device.rt.db.all<{ id: string }>("SELECT id FROM learning_event ORDER BY id")).map((row) => row.id);

describe("three heavy years, the iPad on iCloud only", () => {
  it("every rating reaches every device and each backend once, under 8 MB, within each device's carries a day", async () => {
    await within(async (f) => {
      const phone = await f.add("iphone-both");
      await f.start(phone, false);
      const pad = await f.add("ipad-icloud", { name: "iPad" });
      const android = await f.add("android");
      await f.join(android, phone);
      const pc = await f.add("windows");
      await f.join(pc, phone);
      const devices = [phone, pad, android, pc];
      const shares = [0.4, 0.2, 0.2, 0.2];
      const history = heavyHistory(devices.map((device, at) => ({ id: device.rt.device.deviceId, share: shares[at]! })));
      for (const device of devices) await logAsOwn(device, history.get(device.rt.device.deviceId)!);
      // A carrier's day's carries after each of its syncs: they only grow within a Berlin day, so each day's count is among them.
      const carried: { writes: number; current: number }[] = [];
      for (const device of [phone, android, pc]) {
        const sync = device.sync;
        device.sync = async () => {
          const outcomes = await sync();
          carried.push(device.rt.device.relay.carryDay ?? { writes: 0, current: 0 });
          return outcomes;
        };
      }
      const { devicePuts, spacePuts } = await days(f, 12);
      const events: LearningEvent[] = [...history.values()].flat();
      for (const device of devices) expect((await ids(device)).length, device.name).toBe(events.length);
      const relay = copiesOf(await relayFiles(phone), events);
      const icloud = copiesOf(icloudFiles(f), events);
      const usage = await relayUsage(f);
      console.log(JSON.stringify({ events: events.length, relayMB: usage.bytes / MB, relayFiles: usage.files, devicePuts, spacePuts, carriesADay: Math.max(...carried.map((one) => one.writes)) }));
      expect([counted(relay), relay.copies]).toEqual([{ missing: 0, doubled: 0, misplaced: 0 }, events.length]);
      expect([counted(icloud), icloud.copies]).toEqual([{ missing: 0, doubled: 0, misplaced: 0 }, events.length]);
      expect(usage.bytes).toBeLessThan(8 * MB);
      expect(usage.files).toBeLessThanOrEqual(400);
      expect([devicePuts <= 40, spacePuts <= 100]).toEqual([true, true]);
      for (const day of carried) expect([day.writes <= CARRY_WRITES_A_DAY, day.current <= CURRENT_CARRIES_A_DAY]).toEqual([true, true]);
      expect(carried.some((day) => day.writes > 0)).toBe(true);
      expect(devices.flatMap((device) => [device.rt.device.relay.problem, device.rt.device.sync.problem])).toEqual(devices.flatMap(() => [null, null]));
    });
  }, 240_000);
});

describe("what every kind wrote, for an older app to read", () => {
  it("each backend holds every rating once, in its own device's month file or a carrier's copy of it; `CARRY_FIXTURE` dumps the files", async () => {
    await within(async (f) => {
      await play(f, ["iphone-both", "ipad-icloud", "android", "windows"]);
      const phone = f.devices[0]!;
      const events = await phone.rt.db.all<{ id: string; device: string; t: number }>("SELECT id, device, t FROM learning_event ORDER BY id");
      const icloud = icloudFiles(f);
      const relay = await relayFiles(phone);
      expect(counted(copiesOf(icloud, events))).toEqual({ missing: 0, doubled: 0, misplaced: 0 });
      expect(counted(copiesOf(relay, events))).toEqual({ missing: 0, doubled: 0, misplaced: 0 });
      const target = process.env.CARRY_FIXTURE;
      if (target) writeFileSync(target, JSON.stringify({ now: f.world.clock.now(), events: events.map((event) => event.id), icloud, relay }));
    });
  });
});

describe("a carried file lost on the relay", () => {
  it("is written again from the next complete listing", async () => {
    await within(async (f) => {
      await gather(f, ["iphone-both", "ipad-icloud", "android"]);
      const [phone, pad, android] = f.devices as [Device, Device, Device];
      const paths = async () => (await f.world.fake.rows<{ path: string }>("SELECT path FROM relay_file WHERE version IS NOT NULL")).map((row) => row.path);
      const held = new Set(await paths());
      await rateCard(pad.rt, pad.rt.learning.notes[0]!.id, 3, 4000);
      await converge(f);
      const carried = (await paths()).filter((path) => !held.has(path));
      expect(carried).toHaveLength(1);
      expect(await ids(android)).toEqual(await ids(pad));
      await f.world.fake.rows("DELETE FROM relay_file WHERE path = ?1", carried[0]!);
      await f.world.fake.rows("UPDATE relay_space SET list_seq = list_seq + 1, files = files - 1");
      f.world.clock.advance(HOUR);
      await converge(f);
      expect(await paths()).toContain(carried[0]);
      const reader = await f.add("android", { name: "Android 2" });
      await f.join(reader, phone);
      await converge(f);
      expect(await ids(reader)).toEqual(await ids(pad));
    });
  });
});

describe("an iPhone on both whose first iCloud listing is behind the iCloud-only iPad's files", () => {
  const arrivals = [
    { arrival: "a new one that joined the relay first", restored: false },
    { arrival: "the old one's backup restored on a new one, the old one gone", restored: true },
  ];
  for (const { arrival, restored } of arrivals) {
    it(`${arrival}: the iPad's own files in iCloud stay as they are, at most a copy beside each month; its latest rating reaches all`, async () => {
      await within(async (f) => {
        await gather(f, ["iphone-both", "ipad-icloud", "android"]);
        const [phone, pad, android] = f.devices as [Device, Device, Device];
        const card = pad.rt.learning.notes[0]!.id;
        await rateCard(pad.rt, card, 3, 4000);
        await converge(f);
        const backup = restored ? await f.restore(phone) : null;
        // The iPad rates again and syncs; no iPhone has carried it yet, so the relay's copy lacks it.
        const before = await ids(pad);
        await rateCard(pad.rt, card, 4, 5000);
        await pad.sync();
        const latest = (await ids(pad)).filter((id) => !before.includes(id));
        expect(latest).toHaveLength(1);
        if (backup) await f.retire(phone);
        const iphone = backup ?? (await f.add("iphone-both", { name: "iPhone 2" }));
        // It joins the relay by a code and syncs it first; iCloud's first gathering then finishes before the iPad's files came.
        await f.join(iphone, android);
        await runSync(iphone.rt, iphone.rt.deps.relay!, null, "relay");
        const padId = pad.rt.device.deviceId;
        const padFiles = (copies: boolean) =>
          [...f.icloud.files].filter(([path]) => path.startsWith(`${padId}/`) && path.includes("/carried-") === copies).map(([path, file]) => [path, file.version]);
        const held = padFiles(false);
        await runSync(iphone.rt, f.icloud.backend({ behind: (file) => file.device === padId }));
        expect(padFiles(false)).toEqual(held);
        await converge(f);
        expect(padFiles(false)).toEqual(held);
        // A copy the listing behind wrote beside a month it hid: one at most, which then covers it.
        expect(padFiles(true).length).toBeLessThanOrEqual(held.length - 1);
        for (const device of f.devices) expect(await ids(device), device.name).toContain(latest[0]);
        const events = await pad.rt.db.all<{ id: string; device: string; t: number }>("SELECT id, device, t FROM learning_event");
        expect(counted(copiesOf(icloudFiles(f), events))).toMatchObject({ missing: 0, misplaced: 0 });
        expect(counted(copiesOf(await relayFiles(android), events))).toEqual({ missing: 0, doubled: 0, misplaced: 0 });
      });
    });
  }
});

describe("the rename edge: an iCloud-only iPad renamed by a restore while the iPhone on both carries it", () => {
  it("converges; in the rename's month at most 2 relay PUTs a new rating of the new folder; one renamed history at most twice", async () => {
    await within(async (f) => {
      await gather(f, ["iphone-both", "ipad-icloud", "android"]);
      const [phone, pad, android] = f.devices as [Device, Device, Device];
      const cards = pad.rt.learning.notes.map((note) => note.id);
      for (const [at, card] of cards.entries()) await rateCard(pad.rt, card, 3, 1000 + at);
      await converge(f);
      const old = pad.rt.device.deviceId;
      const history = (await ids(pad)).filter((id) => id.startsWith(`${old}:`));
      // The restore: a second iPad with the same id, both in use; one of them takes a new id.
      const copy = await f.restore(pad);
      await edit(pad, 1, false);
      await edit(copy, 2, false);
      await converge(f);
      const renamed = [pad, copy].find((one) => one.rt.device.deviceId !== old)!;
      expect(renamed).toBeDefined();
      const from = f.world.sent.length;
      const rated = 4;
      for (let at = 0; at < rated; at++) {
        f.world.clock.advance(HOUR);
        await rateCard(renamed.rt, cards[at % cards.length]!, 4, 2000 + at);
        await converge(f);
      }
      // The current months the day's carries held back (4 a day) go the next day.
      f.world.clock.advance(DAY);
      const end = await converge(f);
      console.log(JSON.stringify({ rename: { rated, puts: puts(f, from) } }));
      const all = await ids(phone);
      for (const device of f.devices) expect(await ids(device), device.name).toEqual(all);
      expect(end.rounds).toBeLessThan(6);
      expect(puts(f, from)).toBeLessThanOrEqual(2 * rated);
      const events = (await phone.rt.db.all<{ id: string; device: string; t: number }>("SELECT id, device, t FROM learning_event"));
      const relay = copiesOf(await relayFiles(android), events);
      expect(relay.missing).toEqual([]);
      expect(relay.copies).toBeLessThanOrEqual(events.length + history.length);
      expect(relay.doubled.every((id) => history.includes(id))).toBe(true);
    });
  });
});

describe("another device's file read in part on iCloud, lacking a rating the iPhone on both holds", () => {
  const F = "dgone00000001";
  const line = (seq: number, t: number, extra: Record<string, unknown> = {}) =>
    JSON.stringify({ id: `${F}:${seq}.abcdefgh`, device: F, seq, t, kind: "rate", cardId: "k1", rating: 3, durationMs: 1000, ...extra });
  const cases = [
    { name: "W1 b: a line of an event kind this app doesn't know", kept: (t: number) => `{"id":"${F}:3.abcdefgh","device":"${F}","seq":3,"t":${t},"kind":"star","cardId":"k1"}`, marked: false },
    { name: "W1 c: a known event with a field this app doesn't know (R1)", kept: (t: number) => line(3, t, { stars: 2 }), marked: true },
  ];
  for (const { name, kept, marked } of cases) {
    it(`${name}: the line stays in the file, the relay gets no copy, and the read mark is as before`, async () => {
      await within(async (f) => {
        const phone = await f.add("iphone-both");
        const t = f.world.clock.now() - HOUR;
        const file = eventFileName(eventMonth(t));
        // The iPhone, on iCloud only so far, holds the folder's first rating; then the file holds another and the unknown line.
        f.icloud.put(F, file, `{"v":1}\n${line(1, t)}\n`);
        await phone.sync();
        const text = `{"v":1}\n${line(2, t)}\n${kept(t)}\n`;
        f.icloud.put(F, file, text);
        await f.start(phone, false);
        const android = await f.add("android");
        await f.join(android, phone);
        await converge(f);
        f.world.clock.advance(DAY);
        await converge(f);
        expect(f.icloud.files.get(`${F}/${file}`)?.text).toBe(text);
        expect((await relayFiles(android)).filter((one) => one.device === F)).toEqual([]);
        const mark = markOf({ device: F, name: file });
        expect(phone.rt.device.sync.notWhole).toContain(mark);
        expect(phone.rt.device.sync.read[mark]).toBe(marked ? String(f.icloud.files.get(`${F}/${file}`)?.version) : "");
      });
    });
  }
});
