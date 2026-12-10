/**
 * A restored install whose first iCloud listing is behind on its own folder (docs/sync.md › A database in another container): a
 * backup restored onto a new phone, or onto the same phone erased, whose iCloud is signed out at first and signed in again, while
 * the old phone rated after the backup and is gone since. Its first complete listings lack the files the old phone wrote; no
 * rating made after the backup may be lost, on iCloud only and with the relay beside it. Each phone launches as the app does
 * (`testing/launch.ts`: the device marker of its container).
 */
import { copyFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import type { Clock } from "@studium-autopilot/core";
import { allEvents } from "../../data/learningRepo";
import { addDeck, addNote } from "../cardActions";
import { rateCard } from "../learningLog";
import type { Runtime } from "../runtime";
import { createTestEnvironment, type TestEnvironment } from "../testing/nodeDeps";
import type { SyncFile } from "./backend";
import { memoryCloud, type MemoryCloud } from "./memoryCloud";
import { runSync, setSync } from "./runSync";
import { closeRuntime, raceDevice } from "./testing/hookedRuntime";
import { copyDatabase, eraseContainer, launch } from "./testing/launch";

const T0 = Date.UTC(2026, 10, 28, 13, 0);
const DAY = 86_400_000;

const runtimes: Runtime[] = [];
afterEach(async () => {
  for (const rt of runtimes.splice(0)) await closeRuntime(rt);
});

function testClock(): Clock & { at(t: number): void } {
  let now = T0;
  return { now: () => now, at: (t) => void (now = t) };
}

interface Clouds {
  icloud: MemoryCloud;
  relay: MemoryCloud | null;
}

/** One sync on each backend the device uses, iCloud first (the background task's order without a waiting relay write). */
async function syncAll(rt: Runtime, clouds: Clouds, icloud = clouds.icloud.backend(), relay = clouds.relay?.backend()): Promise<void> {
  await runSync(rt, icloud);
  if (relay) await runSync(rt, relay, null, "relay");
}

/** Days after T0 of each rating a device holds. */
const days = async (rt: Runtime) =>
  (await allEvents(rt.db)).flatMap((event) => (event.kind === "rate" ? [Math.round((event.t - T0) / DAY)] : [])).sort((a, b) => a - b);
const titles = (rt: Runtime) => rt.learning.decks.map((one) => one.title).sort();

/**
 * The old phone: a card rated on day 0, synced and read back, then backed up (`synced` false: backed up before its first sync,
 * which follows); after the backup it rates on day 1 (November) and day 4 (December, a month file the backup never knew), and
 * adds a deck or not (then its state file stays as the backup knew it), synced, and is never opened again (wiped or retired).
 */
async function oldPhone(clock: Clock & { at(t: number): void }, clouds: Clouds, withDeck: boolean, synced = true) {
  const env = createTestEnvironment();
  const phone = (await launch(11, clock, env)).rt;
  if (clouds.relay) await setSync(phone, "relay", { on: true });
  const deck = await addDeck(phone, { title: "Makro", moduleCode: null });
  await addNote(phone, deck, { kind: "basic", front: "BIP", back: "?" });
  const card = phone.learning.notes[0]?.id ?? "";
  await rateCard(phone, card, 3, 4000);
  if (synced) {
    await syncAll(phone, clouds);
    await syncAll(phone, clouds);
  }
  const me = phone.device.deviceId;
  await closeRuntime(phone);
  const backup = join(env.root, "backup.db");
  copyFileSync(env.dbPath, backup);
  const later = (await launch(11, clock, env)).rt;
  expect(later.device.deviceId).toBe(me);
  clock.at(T0 + DAY);
  await rateCard(later, card, 3, 4000);
  if (withDeck) await addDeck(later, { title: "Mikro", moduleCode: null });
  await syncAll(later, clouds);
  clock.at(T0 + 4 * DAY);
  await rateCard(later, card, 4, 4000);
  await syncAll(later, clouds);
  await closeRuntime(later);
  return { env, backup, me, card };
}

type Restore = "new phone" | "sign-out and sign-in";
/** The restored install's relay: its Keychain item came back (the same phone's backup), or not (`no-key`: another phone's). */
type Relay = "none" | "key kept" | "no key";
/** What its first listings lack: its whole folder, or only the month the backup never knew. */
type Lag = "folder" | "new month";

/**
 * The backup restored (onto a new phone, or onto the same phone, whose iCloud is signed out at first and signed in again), rating
 * on day 5; its first iCloud listing says complete and lacks every file of its own folder, then catches up.
 */
async function restored(
  clock: Clock & { at(t: number): void },
  clouds: Clouds,
  { how, relay, lag }: { how: Restore; relay: Relay; lag: Lag },
  old: { env: TestEnvironment; backup: string; me: string; card: string },
) {
  let env = old.env;
  if (how === "new phone") env = copyDatabase(old.backup);
  else {
    eraseContainer(env);
    copyFileSync(old.backup, env.dbPath);
  }
  clock.at(T0 + 5 * DAY);
  const rt = (await launch(how === "new phone" ? 37 : 11, clock, env)).rt;
  runtimes.push(rt);
  let signedIn = how === "new phone";
  let caughtUp = false;
  const lagging = (file: SyncFile) => file.device === old.me && (lag === "folder" || file.name === "learning-2026-12.jsonl");
  const icloud = clouds.icloud.backend({ online: () => signedIn, behind: (file) => !caughtUp && lagging(file) });
  const relayBackend = relay === "none" ? undefined : clouds.relay?.backend(relay === "no key" ? { online: () => false, reason: () => "no-key" } : {});
  const sync = () => syncAll(rt, clouds, icloud, relayBackend);
  if (how === "sign-out and sign-in") await sync();
  await rateCard(rt, old.card, 1, 4000);
  signedIn = true;
  await sync();
  await sync();
  caughtUp = true;
  await sync();
  await sync();
  return rt;
}

interface Case {
  how: Restore;
  relay: Relay;
  lag: Lag;
  deck: boolean;
  /** The backup was made before the old phone's first sync. */
  unsynced?: true;
}

const cases: Case[] = [
  ...(["new phone", "sign-out and sign-in"] as const).flatMap((how) =>
    (["none", "key kept", "no key"] as const).flatMap((relay) =>
      (["folder", "new month"] as const).flatMap((lag) => [true, false].map((deck): Case => ({ how, relay, lag, deck }))),
    ),
  ),
  ...(["new phone", "sign-out and sign-in"] as const).map((how): Case => ({ how, relay: "none", lag: "folder", deck: true, unsynced: true })),
];

describe("a restored install whose first iCloud listing lacks its own newer files", () => {
  it.each(cases)("loses no rating made after the backup ($how, relay: $relay, lacking: $lag, a deck added: $deck, backed up unsynced: $unsynced)", async (setup) => {
    const clock = testClock();
    const clouds: Clouds = { icloud: memoryCloud("icloud-1"), relay: setup.relay !== "none" ? memoryCloud("space-1", { sequenced: true, skipEchoWrites: true }) : null };
    const old = await oldPhone(clock, clouds, setup.deck, setup.unsynced !== true);
    const rt = await restored(clock, clouds, setup, old);
    // A fresh iPad on iCloud only, and with the relay a fresh device on the relay only: each starts from the files alone.
    clock.at(T0 + 6 * DAY);
    const ipad = (await raceDevice(53, clock)).rt;
    runtimes.push(ipad);
    await runSync(ipad, clouds.icloud.backend());
    const all = [0, 1, 4, 5];
    const decks = setup.deck ? ["Makro", "Mikro"] : ["Makro"];
    expect([await days(rt), titles(rt)]).toEqual([all, decks]);
    expect([await days(ipad), titles(ipad)]).toEqual([all, decks]);
    if (clouds.relay) {
      const other = (await raceDevice(71, clock)).rt;
      runtimes.push(other);
      await setSync(other, "sync", { on: false });
      await setSync(other, "relay", { on: true });
      await runSync(other, clouds.relay.backend(), null, "relay");
      // Without its key the restored phone reaches only iCloud, and nobody carries its rating to the relay.
      expect([await days(other), titles(other)]).toEqual([setup.relay === "no key" ? [0, 1, 4] : all, decks]);
    }
  });
});
