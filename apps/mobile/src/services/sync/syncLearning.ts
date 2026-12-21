/**
 * Other devices' learning events into this device's log (docs/learning.md › App integration, Sync): events the log doesn't hold
 * yet are stored with the device whose file brought them, the cards they touch are replayed (an undo's card through its target)
 * and their cached states and review rows overwritten. When another device's options schedule events already applied here
 * differently, every card is replayed instead. Runs in the caller's transaction, after the rows (the options among them) merged.
 */
import {
  newCardState,
  optionsChangedFrom,
  replay,
  touchedCards,
  type LearningEvent,
  type OptionsVersion,
  type ReviewEntry,
} from "@studium-autopilot/core";
import type { SyncedTx } from "../../data/syncedTx";
import {
  cardsOfEvents,
  eventsForCards,
  insertEvent,
  latestEventTime,
  loadOptionVersions,
  putCardState,
  replaceReviews,
} from "../../data/learningRepo";
import { replayAll } from "../learningLog";

/**
 * One device's events; `source` null for this device's own files, read like any other's: after a restore, and while another
 * device writes this folder under the same id, their events join this device's own (docs/sync.md › One id on two devices).
 */
export interface EventBatch {
  source: string | null;
  events: readonly LearningEvent[];
}

export interface MergedEvents {
  /** Events the log didn't hold. */
  added: number;
  /** Their latest time (0 without any): this device's clock takes it in. */
  latest: number;
  /** Every card was replayed: another device's options changed what was already applied. */
  replayedAll: boolean;
}

/**
 * `optionsBefore`: the options as they were before this sync merged the rows. An event id stands for one event on every device
 * (its tag, core `eventId`), so the log takes each id once: the union of every file's events.
 */
export async function mergeEvents(
  tx: SyncedTx,
  batches: readonly EventBatch[],
  optionsBefore: readonly OptionsVersion[],
): Promise<MergedEvents> {
  const appliedUntil = await latestEventTime(tx);
  const added: LearningEvent[] = [];
  for (const batch of batches) {
    for (const event of batch.events) if (await insertEvent(tx, event, batch.source)) added.push(event);
  }
  const latest = added.reduce((max, event) => Math.max(max, event.t), 0);
  const versions = await loadOptionVersions(tx);
  const changedFrom = optionsChangedFrom(optionsBefore, versions);
  if (changedFrom !== null && changedFrom <= appliedUntil) {
    await replayAll(tx);
    return { added: added.length, latest, replayedAll: true };
  }
  if (added.length === 0) return { added: 0, latest, replayedAll: false };
  const targets = added.flatMap((event) => (event.kind === "undo" ? [event.target] : []));
  const known = await cardsOfEvents(tx, targets);
  const cards = touchedCards(added, (id) => known.get(id) ?? null);
  const result = replay(await eventsForCards(tx, cards), cards, versions);
  const reviews = new Map<string, ReviewEntry[]>();
  for (const review of result.reviews) {
    const list = reviews.get(review.cardId);
    if (list) list.push(review);
    else reviews.set(review.cardId, [review]);
  }
  for (const card of cards) {
    await putCardState(tx, card, result.states.get(card) ?? newCardState());
    await replaceReviews(tx, card, reviews.get(card) ?? []);
  }
  return { added: added.length, latest, replayedAll: false };
}
