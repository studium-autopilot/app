/**
 * A database emptied on this device (leaving the demo: `wipeAll`) while its folder in the cloud still holds its ratings
 * (docs/sync.md › A database in another container). The demo is open to a device whose decks were all deleted (`mayEnterDemo`
 * doesn't count ratings), so those ratings, of cards no longer there, are what only the folder holds. After an iCloud sign-out
 * and sign-in the first listings may lack the folder's files; none of its ratings may be lost.
 */
import { afterEach, describe, expect, it } from "vitest";
import type { Clock } from "@studium-autopilot/core";
import { allEvents } from "../../data/learningRepo";
import { addDeck, addNote, removeDeck } from "../cardActions";
import { mayEnterDemo } from "../demo";
import { rateCard } from "../learningLog";
import { wipeAll } from "../reset";
import type { Runtime } from "../runtime";
import { memoryCloud } from "./memoryCloud";
import { runSync, setSync } from "./runSync";
import { closeRuntime, raceDevice } from "./testing/hookedRuntime";

const T0 = Date.UTC(2026, 10, 28, 13, 0);
const DAY = 86_400_000;

const runtimes: Runtime[] = [];
afterEach(async () => {
  for (const rt of runtimes.splice(0)) await closeRuntime(rt);
});

const days = async (rt: Runtime) =>
  (await allEvents(rt.db)).flatMap((event) => (event.kind === "rate" ? [Math.round((event.t - T0) / DAY)] : [])).sort((a, b) => a - b);

type Listing = "its own files listed" | "behind after a sign-out and sign-in";

const cases: { listing: Listing; relay: boolean }[] = (["its own files listed", "behind after a sign-out and sign-in"] as const).flatMap((listing) =>
  [false, true].map((relay) => ({ listing, relay })),
);

describe("a database emptied by leaving the demo", () => {
  it.each(cases)("loses none of the ratings its folder holds (listing: $listing, relay: $relay)", async ({ listing, relay }) => {
    let now = T0;
    const clock: Clock = { now: () => now };
    const icloud = memoryCloud("icloud-1");
    const space = memoryCloud("space-1", { sequenced: true, skipEchoWrites: true });
    const phone = (await raceDevice(11, clock)).rt;
    runtimes.push(phone);
    if (relay) await setSync(phone, "relay", { on: true });
    const syncAll = async (behind = false) => {
      await runSync(phone, icloud.backend({ behind: (file) => behind && file.device === me }));
      if (relay) await runSync(phone, space.backend(), null, "relay");
    };
    const me = phone.device.deviceId;
    const deck = await addDeck(phone, { title: "Makro", moduleCode: null });
    await addNote(phone, deck, { kind: "basic", front: "BIP", back: "?" });
    await rateCard(phone, phone.learning.notes[0]?.id ?? "", 3, 4000);
    await syncAll();
    await syncAll();
    // Every deck deleted, no login: the demo is open; leaving it empties the database.
    await removeDeck(phone, deck);
    await syncAll();
    expect(mayEnterDemo(phone)).toBe(true);
    await wipeAll(phone);
    now = T0 + DAY;
    const next = await addDeck(phone, { title: "Mikro", moduleCode: null });
    await addNote(phone, next, { kind: "basic", front: "Nutzen", back: "?" });
    await rateCard(phone, phone.learning.notes[0]?.id ?? "", 4, 4000);
    const lags = listing === "behind after a sign-out and sign-in";
    await syncAll(lags);
    await syncAll(lags);
    await syncAll();
    await syncAll();
    const ipad = (await raceDevice(53, clock)).rt;
    runtimes.push(ipad);
    await runSync(ipad, icloud.backend());
    expect([await days(phone), await days(ipad)]).toEqual([
      [0, 1],
      [0, 1],
    ]);
  });
});
