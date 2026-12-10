/**
 * Test support, imported only by tests: a heavy learning history, the S0 fix round's size probe's generator
 * (`s0fix1Size.test.ts`): three heavy years at R0's 17,075 ratings a year (51,225), split over the devices by their shares,
 * evenly over the years, 2,000 cards, each rating with the device's own id and sequence. Seeded, so every run makes the same
 * history. Each device's events go into its log as its own (rated here), in one transaction.
 */
import type { LearningEvent } from "@studium-autopilot/core";
import { insertEvent } from "../../../../data/learningRepo";
import { syncedTx } from "../../../../data/testing/syncedTx";
import type { Device } from "./fleet";

const DAY = 86_400_000;
/** The first rating: 1 October 2023, 10:00 in Berlin. */
export const HISTORY_START = Date.UTC(2023, 9, 1, 8);
export const HEAVY_YEAR = 17_075;
const alphabet = "abcdefghijklmnopqrstuvwxyz0123456789";

export function heavyHistory(devices: readonly { id: string; share: number }[], years = 3, seed = 7): Map<string, LearningEvent[]> {
  let state = seed;
  const rand = () => (state = (state * 1103515245 + 12345) % 2 ** 31) / 2 ** 31;
  const id = (n: number) => Array.from({ length: n }, () => alphabet[Math.floor(rand() * 36)]).join("");
  const notes = Array.from({ length: 2000 }, () => `n${id(11)}`);
  const byDevice = new Map<string, LearningEvent[]>(devices.map((device) => [device.id, []]));
  const seqs = new Map<string, number>();
  const total = HEAVY_YEAR * years;
  for (let i = 0; i < total; i++) {
    const r = rand();
    let acc = 0;
    const device = devices.find((one) => (acc += one.share) >= r) ?? devices[0]!;
    const seq = (seqs.get(device.id) ?? 0) + 1;
    seqs.set(device.id, seq);
    const t = HISTORY_START + Math.floor((i / total) * years * 365 * DAY) + Math.floor(rand() * 9_000);
    byDevice.get(device.id)!.push({
      id: `${device.id}:${seq}.${id(8)}`, device: device.id, seq, t, kind: "rate",
      cardId: notes[Math.floor(rand() * notes.length)]!, rating: (1 + Math.floor(rand() * 4)) as 1 | 2 | 3 | 4, durationMs: Math.floor(rand() * 60_000),
    });
  }
  return byDevice;
}

/** `events` into `device`'s log as its own, in one transaction. */
export async function logAsOwn(device: Device, events: readonly LearningEvent[]): Promise<void> {
  await device.rt.db.transaction(async (tx) => {
    for (const event of events) await insertEvent(syncedTx(tx), event);
  });
}
