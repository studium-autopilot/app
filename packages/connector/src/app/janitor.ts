/**
 * The janitor (cron): what the connector keeps, it keeps only while it serves someone. Every hour, expired pairing and
 * authorization codes go: an open pairing row is what the pepper and a copy of D1 could search for K (2^50 codes), so none
 * outlives its 10 minutes by more than an hour. Registered clients without a grant go then too, an hour after they registered:
 * anyone may register, and the sign-in a registration is for takes minutes. Daily, besides those: a grant goes after 30 days
 * without a refresh or 90 days in all; a link goes 30 days after the app last uploaded or checked in, or a day after its last
 * pairing code when no AI client ever connected (or all were disconnected), its text and card pack first; a deck an AI client sent goes 14 days after it was sent
 * if the app never took it, a Lernplan change 7 days after if the app never applied it; and a pack whose link is gone. Deleting on "Trennen" happens at once, in the API; this catches what nobody ended.
 * Every hour too, a file request goes an hour after it was asked, its copy first, and a copy no request names any more goes
 * (R2 failed to delete it with its row; docs/connector.md › Files).
 */
import type { Clock } from "@studium-autopilot/core";
import type { ConnectorStore, HourlyCounts, SweepCounts, SweepCutoffs } from "../store";
import { removePacksOf } from "./packApi";

const DAY_MS = 86_400_000;
export const UNSEEN_DAYS = 30;
const UNPAIRED_DAYS = 1;
const UNUSED_CLIENT_MS = 3_600_000;

export async function sweepExpired(store: ConnectorStore, clock: Clock): Promise<HourlyCounts> {
  const now = clock.now();
  const counts = await store.deleteExpired({ now, unusedClientsSince: now - UNUSED_CLIENT_MS });
  // A copy R2 couldn't delete keeps its row (null), and the next run tries again.
  return store.files ? { ...counts, files: await store.files.sweep(now) } : counts;
}

/** R2 deletes at most this many keys in one call. */
const PACK_BATCH = 1_000;

/**
 * The packs of the links this sweep deletes, before their rows, so no object outlives its link; the links of a batch whose
 * delete failed stay until the next run (`keep`). A link seen between this and the sweep stays too, and its row must then name no
 * pack (`removed`).
 */
async function removeStalePacks(
  store: ConnectorStore,
  cutoffs: SweepCutoffs,
): Promise<{ keep: string[]; removed: string[] }> {
  if (!store.text || !store.staleLinks) return { keep: [], removed: [] };
  const stale = await store.staleLinks(cutoffs);
  const keep: string[] = [];
  const removed: string[] = [];
  for (let at = 0; at < stale.length; at += PACK_BATCH) {
    const batch = stale.slice(at, at + PACK_BATCH);
    ((await removePacksOf(store, batch)) ? removed : keep).push(...batch);
  }
  return { keep, removed };
}

export async function sweep(store: ConnectorStore, clock: Clock): Promise<SweepCounts> {
  const now = clock.now();
  const cutoffs: SweepCutoffs = {
    now,
    unseenSince: now - UNSEEN_DAYS * DAY_MS,
    unpairedSince: now - UNPAIRED_DAYS * DAY_MS,
    unusedClientsSince: now - UNUSED_CLIENT_MS,
  };
  const { keep, removed } = await removeStalePacks(store, cutoffs);
  const counts = await store.sweep({
    ...cutoffs,
    ...(keep.length ? { keep } : {}),
    ...(removed.length ? { packsRemoved: removed } : {}),
  });
  return {
    ...counts,
    decks: await store.inbox.deleteExpired(now),
    planChanges: (await store.plans?.deleteExpired(now)) ?? 0,
    ...(store.removeStrayPacks ? { strayPacks: await store.removeStrayPacks() } : {}),
  };
}
