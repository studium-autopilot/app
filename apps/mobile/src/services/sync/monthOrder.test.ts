import { afterEach, describe, expect, it } from "vitest";
import { addDeck, addNote } from "../cardActions";
import { rateCard } from "../learningLog";
import type { Runtime } from "../runtime";
import { memoryCloud } from "./memoryCloud";
import { runSync, setSync } from "./runSync";
import { closeRuntime, raceDevice } from "./testing/hookedRuntime";

let now = Date.UTC(2026, 8, 20, 10, 0);
const clock = { now: () => now };

const runtimes: Runtime[] = [];
afterEach(async () => {
  for (const rt of runtimes.splice(0)) await closeRuntime(rt);
});

describe("a cloud that takes only part of a device's files (the relay's lone space at its first MB)", () => {
  it("gets the state file first, then the months newest first; the older ones wait on the device until there is room", async () => {
    now = Date.UTC(2026, 8, 20, 10, 0);
    const { rt } = await raceDevice(11, clock);
    runtimes.push(rt);
    await setSync(rt, "relay", { on: true });
    const deck = await addDeck(rt, { title: "Makro", moduleCode: null });
    await addNote(rt, deck, { kind: "basic", front: "BIP", back: "?" });
    const card = rt.learning.notes[0]!.id;
    for (const month of [8, 9, 10]) {
      now = Date.UTC(2026, month, 20, 10, 0);
      await rateCard(rt, card, 3, 4000);
    }
    const cloud = memoryCloud("space-1", { sequenced: true, skipEchoWrites: true });
    let room = 2;
    await runSync(rt, cloud.backend({ refused: () => (cloud.files.size >= room ? "full" : null) }), null, "relay");
    const names = () => [...cloud.files.keys()].map((path) => path.split("/")[1]).sort();
    expect([names(), rt.device.relay.problem]).toEqual([["learning-2026-11.jsonl", "state.json"], "full"]);
    room = 4;
    await runSync(rt, cloud.backend({ refused: () => (cloud.files.size >= room ? "full" : null) }), null, "relay");
    expect([names(), rt.device.relay.problem]).toEqual([["learning-2026-09.jsonl", "learning-2026-10.jsonl", "learning-2026-11.jsonl", "state.json"], null]);
  });
});
