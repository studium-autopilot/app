/**
 * A database's former folder in iCloud (docs/sync.md › A database in another container, › Carrying): a database that took a new
 * id (leaving the demo, or restored from a backup made before its first sync) has no iCloud read mark of its old folder, whose
 * `state.json` it read on the relay. The old install's last relay write waited (a rating in its iCloud file alone), and this
 * database's first iCloud listing lacks the old folder. A carrier writes only copies beside a device's own files, so the old
 * folder's own iCloud files stay as the old install left them and that rating reaches every device (U-backends); so too with the
 * listing whole, or a backup made after the first sync.
 */
import { copyFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect } from "vitest";
import type { Clock } from "@studium-autopilot/core";
import { allEvents } from "../../data/learningRepo";
import { addDeck, addNote, removeDeck } from "../cardActions";
import { mayEnterDemo } from "../demo";
import { rateCard } from "../learningLog";
import { wipeAll } from "../reset";
import type { Runtime } from "../runtime";
import { createTestEnvironment } from "../testing/nodeDeps";
import { because, target, type Unit } from "./matrix/testing/units";
import { memoryCloud, type MemoryCloud } from "./memoryCloud";
import { runSync, setSync } from "./runSync";
import { closeRuntime, raceDevice } from "./testing/hookedRuntime";
import { eraseContainer, launch } from "./testing/launch";

const T0 = Date.UTC(2026, 10, 27, 13, 0);
const DAY = 86_400_000;
const UNITS: readonly Unit[] = ["U-backends"];

const runtimes: Runtime[] = [];
afterEach(async () => {
  for (const rt of runtimes.splice(0)) await closeRuntime(rt);
});

/** Days after T0 of each rating a device holds. */
const days = async (rt: Runtime) =>
  (await allEvents(rt.db)).flatMap((event) => (event.kind === "rate" ? [Math.round((event.t - T0) / DAY)] : [])).sort((a, b) => a - b);

/** A folder's own files in a cloud (its `state.json` and month files, not carriers' copies beside them) with their versions. */
const ownFiles = (cloud: MemoryCloud, device: string) =>
  [...cloud.files].filter(([path]) => path.startsWith(`${device}/`) && /\/(state\.json|learning-\d{4}-\d{2}\.jsonl)$/.test(path)).map(([path, file]) => [path, file.version]);

describe("a database's former folder, its last relay write waiting, and a first iCloud listing behind it", () => {
  for (const behind of [false, true]) {
    const units = behind ? UNITS : [];
    target(units, `leaving the demo loses none of the ratings its folder holds (iCloud listing behind: ${behind})`, async () => {
      let now = T0;
      const clock: Clock = { now: () => now };
      const icloud = memoryCloud("icloud-1");
      const space = memoryCloud("space-1", { sequenced: true, skipEchoWrites: true });
      const phone = (await raceDevice(11, clock)).rt;
      runtimes.push(phone);
      await setSync(phone, "relay", { on: true });
      const me = phone.device.deviceId;
      let lagging = false;
      let relayUp = true;
      const syncAll = async () => {
        await runSync(phone, icloud.backend({ behind: (file) => lagging && file.device === me }));
        await runSync(phone, space.backend({ online: () => relayUp }), null, "relay");
      };
      const deck = await addDeck(phone, { title: "Makro", moduleCode: null });
      await addNote(phone, deck, { kind: "basic", front: "BIP", back: "?" });
      const card = phone.learning.notes[0]?.id ?? "";
      await rateCard(phone, card, 3, 4000);
      await syncAll();
      await syncAll();
      now = T0 + DAY;
      await rateCard(phone, card, 4, 4000);
      // Its relay writes wait (offline, paused): the day-1 rating goes to iCloud alone.
      relayUp = false;
      await removeDeck(phone, deck);
      await syncAll();
      await syncAll();
      expect(mayEnterDemo(phone)).toBe(true);
      const held = ownFiles(icloud, me);
      await wipeAll(phone);
      // An iCloud sign-out and sign-in: the first listings lack the old folder.
      relayUp = true;
      lagging = behind;
      now = T0 + 2 * DAY;
      await syncAll();
      await syncAll();
      expect(ownFiles(icloud, me), because(units, "the old folder's own iCloud files are as the old install left them")).toEqual(held);
      lagging = false;
      await syncAll();
      await syncAll();
      const ipad = (await raceDevice(53, clock)).rt;
      runtimes.push(ipad);
      await runSync(ipad, icloud.backend());
      expect([await days(phone), await days(ipad)], because(units, "the phone and an iPad hold every rating of the old folder")).toEqual([
        [0, 1],
        [0, 1],
      ]);
    });
  }

  for (const unsynced of [true, false]) {
    const units = unsynced ? UNITS : [];
    target(units, `a restore with the relay key kept loses no rating made after the backup (backed up before the first sync: ${unsynced})`, async () => {
      let now = T0;
      const clock: Clock & { at(t: number): void } = { now: () => now, at: (t) => void (now = t) };
      const icloud = memoryCloud("icloud-1");
      const space = memoryCloud("space-1", { sequenced: true, skipEchoWrites: true });
      const both = async (rt: Runtime) => {
        await runSync(rt, icloud.backend());
        await runSync(rt, space.backend(), null, "relay");
      };
      const env = createTestEnvironment();
      const phone = (await launch(11, clock, env)).rt;
      await setSync(phone, "relay", { on: true });
      const deck = await addDeck(phone, { title: "Makro", moduleCode: null });
      await addNote(phone, deck, { kind: "basic", front: "BIP", back: "?" });
      const card = phone.learning.notes[0]?.id ?? "";
      await rateCard(phone, card, 3, 4000);
      if (!unsynced) {
        await both(phone);
        await both(phone);
      }
      const me = phone.device.deviceId;
      await closeRuntime(phone);
      const backup = join(env.root, "backup.db");
      copyFileSync(env.dbPath, backup);
      const later = (await launch(11, clock, env)).rt;
      await both(later);
      clock.at(T0 + DAY);
      await rateCard(later, card, 3, 4000);
      await both(later);
      clock.at(T0 + 2 * DAY);
      await rateCard(later, card, 4, 4000);
      // Its relay writes wait (offline, paused): the day-2 rating goes to iCloud alone.
      await runSync(later, icloud.backend());
      await runSync(later, space.backend({ online: () => false }), null, "relay");
      await closeRuntime(later);
      const held = ownFiles(icloud, me);
      // The same phone erased and restored: the Keychain's relay key came back; iCloud signed out at first, then in, behind.
      eraseContainer(env);
      copyFileSync(backup, env.dbPath);
      clock.at(T0 + 5 * DAY);
      const rt = (await launch(11, clock, env)).rt;
      runtimes.push(rt);
      let signedIn = false;
      let caughtUp = false;
      const lagging = icloud.backend({ online: () => signedIn, behind: (file) => !caughtUp && file.device === me });
      const sync = async () => {
        await runSync(rt, lagging);
        await runSync(rt, space.backend(), null, "relay");
      };
      await sync();
      await rateCard(rt, card, 1, 4000);
      signedIn = true;
      await sync();
      await sync();
      expect(ownFiles(icloud, me), because(units, "the old folder's own iCloud files are as the old phone left them")).toEqual(held);
      caughtUp = true;
      await sync();
      await sync();
      clock.at(T0 + 6 * DAY);
      const ipad = (await raceDevice(53, clock)).rt;
      runtimes.push(ipad);
      await runSync(ipad, icloud.backend());
      expect([await days(rt), await days(ipad)], because(units, "the phone and an iPad hold every rating made after the backup")).toEqual([
        [0, 1, 2, 5],
        [0, 1, 2, 5],
      ]);
    });
  }
});
