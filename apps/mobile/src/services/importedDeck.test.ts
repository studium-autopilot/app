import { afterEach, describe, expect, it } from "vitest";
import { decodeEventFile, encodeEventFile, publishedCalendar } from "@studium-autopilot/core";
import { allEvents } from "../data/learningRepo";
import { replayAll } from "./learningLog";
import { openRuntime } from "./openRuntime";
import type { Runtime } from "./runtime";
import { closeRuntime } from "./sync/testing/hookedRuntime";
import { createTestEnvironment } from "./testing/nodeDeps";

/** The rows the app's import from the Obsidian template wrote until 29.12.2026, as it stored them (invented cards). */
const AT = 1794826800000;
const DECK = { id: "deck-wy5uwaxebies", title: "B180 Grundlagen", moduleCode: "B180", paused: false, position: 0 };
const note = (id: string, kind: string, front: string, back: string, position: number) => ({
  id,
  kind,
  front,
  back,
  chapter: null,
  sourceKey: null,
  position,
  deckId: DECK.id,
});
const NOTES = [
  note("k1a2b3c", "basic", "Was ist die Bilanz?", "Vermögen und Kapital zu einem Stichtag", 0),
  note("k4d5e6f", "reversed", "Aktiva", "Vermögen", 1),
];
const EVENTS = [
  { seq: 1791190800000000, kind: "rate", card: "k1a2b3c", rating: 3, ms: 4000 },
  { seq: 1791277200000000, kind: "rate", card: "k1a2b3c", rating: 3, ms: 3000 },
  { seq: 1791536400000000, kind: "rate", card: "k1a2b3c", rating: 4, ms: 2000 },
  { seq: 1791536400000001, kind: "suspend", card: "k4d5e6f-r", rating: null, ms: null },
];

const runtimes: Runtime[] = [];
afterEach(async () => {
  for (const rt of runtimes.splice(0)) await closeRuntime(rt);
});

describe("a deck imported from the Obsidian template", () => {
  it("still opens with its cards and progress, and its ratings still pass sync's check", async () => {
    const env = createTestEnvironment();
    const open = async () => {
      const rt = await openRuntime(env.deps({ now: () => AT }), publishedCalendar(), () => undefined);
      runtimes.push(rt);
      return rt;
    };
    const { db } = await open();
    for (const [kind, value] of [["deck", DECK] as const, ...NOTES.map((n) => ["note", n] as const)])
      await db.run(
        "INSERT INTO user_row (kind, key, value, updated_at, updated_by, effective_at) VALUES (?, ?, ?, ?, 'dphone', ?)",
        [kind, value.id, JSON.stringify(value), AT, AT],
      );
    for (const { seq, kind, card, rating, ms } of EVENTS)
      await db.run(
        "INSERT INTO learning_event (id, device, seq, t, kind, card_id, rating, duration_ms) VALUES (?, 'obs-Laptop', ?, ?, ?, ?, ?, ?)",
        [`obs-Laptop:${seq}`, seq, Math.floor(seq / 1000), kind, card, rating, ms],
      );
    await replayAll(db);

    const { learning } = await open();
    expect(learning.decks).toMatchObject([{ id: DECK.id, title: "B180 Grundlagen", moduleCode: "B180" }]);
    expect(learning.notes.map((n) => [n.id, n.front])).toEqual([
      ["k1a2b3c", "Was ist die Bilanz?"],
      ["k4d5e6f", "Aktiva"],
    ]);
    expect(learning.states.get("k1a2b3c")).toMatchObject({ phase: "review", reps: 3, intervalDays: 34 });
    expect(learning.states.get("k4d5e6f-r")).toMatchObject({ suspended: true });
    expect(learning.reviews).toHaveLength(3);
    const events = await allEvents(db);
    expect(decodeEventFile(encodeEventFile(events))).toEqual({ kind: "ok", events, skipped: 0, altered: 0 });
  });
});
