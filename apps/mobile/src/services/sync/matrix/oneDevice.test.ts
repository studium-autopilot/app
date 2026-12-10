/**
 * The cross-platform matrix, one device apart from the rest (the design's §5.6, §5.8, §5.15): only one backend down on the
 * iPhone, the other up; one device's clock 9 minutes ahead and another's 30 minutes behind, rows at any skew and ratings within
 * the clock's 10 minutes (docs/sync.md › Merge, One clock); and demo mode on one device.
 */
import { describe, expect, it } from "vitest";
import { markSeen } from "@studium-autopilot/uni";
import type { SyncKey } from "../../../data/deviceRepo";
import { enterDemo } from "../../demo";
import { rateCard } from "../../learningLog";
import * as study from "../../studyActions";
import { converge, deleteTodo, DOCUMENTS, edit, FIRST_TODO, firstStart, held, listDocuments, todos } from "./testing/converge";
import { icloudFiles, relayFiles } from "./testing/files";
import { ALL_KINDS, fleet, KINDS, type Device, type DeviceKind, type Fleet } from "./testing/fleet";
import { ended, gather, sameRows } from "./testing/scenario";

const SECOND = 1000;
const MINUTE = 60_000;

/** Runs `body` on a new fleet and closes it. */
async function within<T>(body: (f: Fleet) => Promise<T>): Promise<T> {
  const f = await fleet();
  try {
    return await body(f);
  } finally {
    await f.close();
  }
}

const eventsOf = async (device: Device): Promise<Set<string>> => new Set((await held(device)).events);
const cardOf = (device: Device, card: string) => device.rt.db.get("SELECT * FROM card_state WHERE card_id = ?", [card]);

describe("only one backend down on the iPhone (iCloud and relay), the other up", () => {
  const cases: { key: SyncKey; down: string; live: DeviceKind; cut: DeviceKind }[] = [
    { key: "sync", down: "iCloud signed out", live: "android", cut: "ipad-icloud" },
    { key: "relay", down: "its relay requests failing", live: "ipad-icloud", cut: "android" },
  ];
  for (const { key, down, live, cut } of cases) {
    it(`${down}: a grade, a deletion and ratings reach ${KINDS[live].name} at once, ${KINDS[cut].name} once it is back`, async () => {
      await within(async (f) => {
        await gather(f, ["iphone-both", "ipad-icloud", "android"]);
        const phone = f.devices[0]!;
        const [reached, waiting] = [live, cut].map((kind) => f.devices.find((device) => device.kind === kind)!) as [Device, Device];
        const other: SyncKey = key === "sync" ? "relay" : "sync";
        phone.down.add(key);
        const edited = await edit(phone, 0);
        await deleteTodo(phone, FIRST_TODO);
        const made = [...edited.rated, ...(edited.undone ? [edited.undone] : [])];
        const outcomes = await phone.sync();
        expect(outcomes[key]?.kind, "the iPhone's sync through the backend that is down").toBe("unavailable");
        expect(outcomes[other]?.kind, "the iPhone's sync through the backend that is up").toBe("synced");
        expect(phone.rt.device[key].problem, "the iPhone's problem with the backend that is down").toBe(key === "relay" ? "offline" : "unavailable");
        expect(phone.rt.device[other].problem, "the iPhone's problem with the backend that is up").toBe(null);
        await converge(f);
        expect(todos(reached), `${reached.name}, on the backend that is up, holds the iPhone's to-do and its deletion`).toEqual(todos(phone));
        const reachedEvents = await eventsOf(reached);
        expect(made.filter((id) => !reachedEvents.has(id)), `the iPhone's ratings ${reached.name} lacks while the other backend is down`).toEqual([]);
        expect(todos(waiting), `${waiting.name}, on the backend that is down, holds none of the iPhone's edits yet`).toContain(FIRST_TODO);
        expect(todos(waiting)).not.toContain(edited.todo);
        phone.down.clear();
        const end = await ended(f, null, new Map([[phone.name, edited]]));
        for (const device of f.devices) {
          expect(todos(device), `${device.name}'s to-dos once the backend is back`).toEqual(todos(phone));
          const events = await eventsOf(device);
          expect(made.filter((id) => !events.has(id)), `the iPhone's ratings and undo ${device.name} lacks once the backend is back`).toEqual([]);
        }
        sameRows(end);
      });
    });
  }
});

describe("clocks: one device 9 minutes ahead, one 30 minutes behind", () => {
  const pairs: { fast: DeviceKind; slow: DeviceKind }[] = [
    { fast: "ipad-icloud", slow: "android" },
    { fast: "windows", slow: "ipad-icloud" },
  ];
  for (const { fast, slow } of pairs) {
    it(`${KINDS[fast].name} ahead, ${KINDS[slow].name} behind: a later edit on the slow one still wins everywhere`, async () => {
      await within(async (f) => {
        const phone = await f.add("iphone-both");
        await listDocuments(phone);
        await firstStart(phone);
        await f.start(phone);
        const ahead = await f.add(fast, { skew: 9 * MINUTE });
        const behind = await f.add(slow, { skew: -30 * MINUTE });
        for (const device of [ahead, behind]) {
          await listDocuments(device);
          if (KINDS[device.kind].relay) await f.join(device, phone);
        }
        await converge(f);
        const document = DOCUMENTS[0]!;
        const todo = "Vom vorgehenden Gerät";
        await study.writeProfile(ahead.rt, { firstName: "Vorgestellt" }, "edit");
        await study.setModuleState(ahead.rt, "B110", { status: "passed", grade: 1.3 });
        await study.addTodo(ahead.rt, { text: todo });
        await markSeen(ahead.rt.documentStore, [document], ahead.rt.deps.clock);
        await converge(f);
        f.world.clock.advance(SECOND);
        // The slow one's clock is behind the fast one's edit it holds: a merge by the devices' clocks alone would keep that edit.
        const grade = (device: Device) => device.rt.user.modules.find((module) => module.code === "B110")?.grade;
        const aheadAt = await behind.rt.db.get<{ at: number }>("SELECT updated_at AS at FROM user_row WHERE kind = 'module' AND key = 'B110'");
        expect(grade(behind), "the slow one holds the fast one's grade before it edits").toBe(1.3);
        expect(behind.rt.deps.clock.now(), "the slow one's clock against the fast one's stamp").toBeLessThan(aheadAt!.at);
        await study.writeProfile(behind.rt, { firstName: "Nachgestellt" }, "edit");
        await study.setModuleState(behind.rt, "B110", { status: "passed", grade: 2 });
        await deleteTodo(behind, todo);
        await markSeen(behind.rt.documentStore, [document], behind.rt.deps.clock);
        const seenAt = (await behind.rt.documentStore.state(document))?.seenAt;
        // Ratings within the clock's 10 minutes, on a pair whose ratings meet without carrying (the iPhone and the fast one share a
        // backend): the fast one rates a card, the iPhone, 9 minutes behind it, rates it again once it holds that rating. The
        // iPhone's comes after it in time, so it is the card's last review on both, as the iPhone showed it. Beyond 10 minutes
        // (the slow one) ratings keep docs/sync.md › Limits' order; rows win at any skew (above).
        const card = phone.rt.learning.notes[0]!.id;
        const first = await rateCard(ahead.rt, card, 3, 4000);
        await converge(f);
        f.world.clock.advance(SECOND);
        const later = await rateCard(phone.rt, card, 1, 4000);
        const shown = await cardOf(phone, card);
        const end = await ended(f, null, new Map());
        const timeOf = async (id: string) => (await phone.rt.db.get<{ t: number }>("SELECT t FROM learning_event WHERE id = ?", [id]))?.t ?? 0;
        expect(await timeOf(later.eventId), "the iPhone's rating stamped after the fast one's it held").toBeGreaterThan(await timeOf(first.eventId));
        const lastReview = async (device: Device) => (await device.rt.db.get<{ id: string }>("SELECT event_id AS id FROM review_log WHERE card_id = ? ORDER BY t DESC LIMIT 1", [card]))?.id;
        for (const device of [phone, ahead]) {
          expect(await lastReview(device), `${device.name}: the iPhone's later rating is the card's last review`).toBe(later.eventId);
          expect(await cardOf(device, card), `${device.name}: the card as the iPhone's later rating left it`).toEqual(shown);
        }
        for (const device of f.devices) {
          expect(device.rt.user.profile.firstName, `${device.name} holds the slow one's later first name`).toBe("Nachgestellt");
          expect(grade(device), `${device.name} holds the slow one's later grade`).toBe(2);
          expect(todos(device), `${device.name} holds the slow one's deletion`).not.toContain(todo);
          expect((await device.rt.documentStore.state(document))?.seenAt, `${device.name} holds the slow one's later acknowledgment`).toBe(seenAt);
        }
        sameRows(end);
      });
    });
  }
});

describe("demo mode on one device: no request, nothing read in", () => {
  for (const kind of ALL_KINDS) {
    it(`${KINDS[kind].name}, its backends on, in demo mode while the others edit and sync`, async () => {
      await within(async (f) => {
        const maker = await gather(f, ["iphone-both", "ipad-icloud", "android"]);
        const demo = await f.add(kind, { name: `${KINDS[kind].label} (demo)` });
        if (KINDS[kind].relay) await f.join(demo, maker!.device);
        await enterDemo(demo.rt, (rt) => rt.reference.chapterLists);
        const from = f.world.sent.length;
        demo.icloudCalls.length = 0;
        const before = await held(demo);
        expect(before.rows.length, "the demo student is there").toBeGreaterThan(0);
        for (const [at, device] of f.devices.entries()) if (device !== demo) await edit(device, at);
        const end = await converge(f);
        const outcomes = Object.values(end.outcomes.get(demo.name)!);
        expect(outcomes, `${demo.name}'s syncs in demo mode`).toEqual(outcomes.map(() => ({ kind: "skipped" })));
        const sent = f.world.sent.slice(from).filter((request) => request.device === demo.env);
        expect(sent.map((request) => `${request.method} ${request.url}`), `${demo.name}'s relay requests in demo mode`).toEqual([]);
        expect(demo.icloudCalls, `${demo.name}'s iCloud calls in demo mode`).toEqual([]);
        expect(await held(demo), `what ${demo.name} holds after the others' syncs: nothing read in`).toEqual(before);
        // Nothing of the demo student goes out either: no file of its id, no row or rating of it on another device.
        const id = demo.rt.device.deviceId;
        const files = [...icloudFiles(f), ...(await relayFiles(f.devices[0]!))];
        expect(files.filter((file) => file.device === id).map((file) => file.name), "the demo device's files on the backends").toEqual([]);
        for (const [name, one] of end.held) {
          if (name === demo.name) continue;
          expect((one.rows as { updated_by: string }[]).filter((row) => row.updated_by === id), `${name} holds rows of the demo`).toEqual([]);
          expect(one.events.filter((event) => before.events.includes(event)), `${name} holds ratings of the demo`).toEqual([]);
        }
        await f.retire(demo);
        sameRows(await ended(f, null, new Map()));
      });
    });
  }
});
