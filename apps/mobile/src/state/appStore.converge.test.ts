/**
 * Whatever the student does on whichever device, in whatever order the devices are open, offline or cut off: once all of them have
 * synced, all hold the same. Random histories over an iPhone in iCloud and on the relay, an iPad in iCloud only, and a PC and an
 * Android phone on the relay only, so everything between the iPad and the PC goes through the iPhone.
 */
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { relayWorld } from "../services/relay/testing/relayWorld";
import { memoryCloud } from "../services/sync/memoryCloud";
import { closeAll, fakeTimers, pass, sideDevice, type Side } from "./testing/sideBySide";
import { held, learn } from "./testing/syncDevices";

beforeEach(fakeTimers);
afterEach(closeAll);

function dice(seed: number) {
  let state = seed;
  const next = () => (state = (state * 48271) % 2147483647) / 2147483647;
  return {
    below: (n: number) => Math.floor(next() * n),
    one: <T>(of: readonly T[]): T | undefined => of[Math.floor(next() * of.length)],
  };
}
type Dice = ReturnType<typeof dice>;

/** One thing a student does, on what this device shows them now. */
async function doSomething({ store }: Side, { below, one }: Dice, n: number): Promise<void> {
  const { study, learning } = store.actions;
  const now = store.getSnapshot();
  const todo = one(now.todos);
  const deck = one(now.learning.decks)?.deck;
  switch (below(11)) {
    case 0:
    case 1:
      return study.addTodo({ text: `Aufgabe ${n}` }).then(() => undefined);
    case 2:
      return todo && study.setTodoDone(todo.id, !todo.done);
    case 3:
      return todo && below(3) === 0 ? study.deleteTodo(todo.id) : undefined;
    case 4:
      return study.setEventState(`ev-${below(3)}`, one([{ done: below(2) === 0 }, { note: `Notiz ${n}` }]) ?? {});
    case 5:
      return study.setModuleState(`ECO${below(3)}`, { status: below(2) === 0 ? "running" : "open" });
    case 6:
      return learning.addDeck({ title: `Stapel ${n}`, moduleCode: null }).then(() => undefined);
    case 7:
      return deck && learning.addNote(deck.id, { kind: "basic", front: `F${n}`, back: "A" }).then(() => undefined);
    case 8:
      return deck && learning.updateDeck(deck.id, { title: `Umbenannt ${n}` });
    case 9:
      return deck && learn(store, deck.id, [3, 1, 4], below(2));
    default:
      return deck && below(4) === 0 ? learning.deleteDeck(deck.id) : undefined;
  }
}

async function history(seed: number, steps: number) {
  const world = await relayWorld();
  const cloud = memoryCloud();
  const iphone = await sideDevice(world, seed + 11, { cloud });
  await iphone.store.ready;
  await iphone.store.actions.study.completeOnboarding({ studyStart: "WS 2025/26", track: "open" });
  await iphone.store.sync();
  const ipad = await sideDevice(world, seed + 37, { relay: false, cloud });
  const pc = await sideDevice(world, seed + 59);
  const android = await sideDevice(world, seed + 83);
  const all = [iphone, ipad, pc, android];
  await Promise.all(all.map((side) => side.store.ready));
  await pass(world, 3_000);

  const d = dice(seed);
  for (let n = 0; n < steps; n++) {
    const side = d.one(all) as Side;
    if (side.front) await doSomething(side, d, n);
    switch (d.below(8)) {
      case 0:
        side.online = !side.online;
        break;
      case 1:
        world.fake.live.drop();
        break;
      case 2:
        side.front = !side.front;
        await (side.front ? side.store.foreground() : side.store.background());
        break;
      default:
    }
    await pass(world, [0, 250, 2_000, 20_000][d.below(4)] ?? 0);
  }

  // All come back, and nobody taps anything: what is left goes by itself.
  for (const side of all) {
    side.online = true;
    if (!side.front) {
      side.front = true;
      await side.store.foreground();
    }
  }
  world.fake.live.drop();
  await pass(world, 12 * 60_000);
  return { all, world };
}

describe("four devices, two ways to sync", () => {
  it.each([1, 2, 3, 4, 5, 6])(
    "hold the same after any history (%i)",
    async (seed) => {
      const { all } = await history(seed * 1_009, 45);
      const [first, ...others] = await Promise.all(all.map((side) => held(side.env)));
      expect(first?.rows.length).toBeGreaterThan(3);
      for (const other of others) expect(other).toEqual(first);
      const shown = all.map(({ store }) => {
        const { todos, learning, study } = store.getSnapshot();
        return { todos, decks: learning.decks, events: study.eventStates };
      });
      for (const one of shown) expect(one).toEqual(shown[0]);
    },
    120_000,
  );
});
