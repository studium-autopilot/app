/**
 * The plan inbox as a grant's access token opens it (`Access.plan`): K and the grant in its closure, so `update_study_plan` seals
 * under K. A queue of immutable changes, not one merged row: the app applies each once and deletes it, so a change the student
 * undid is never served again. Up to 5 changes and 1,536 sealed bytes wait per link; 50 writes a Berlin day per link; 7 days. A
 * resend of this grant's newest waiting change writes nothing. The store checks each cap again in the statement that writes, so
 * requests at once can't pass them (docs/connector.md › Inbox › plan).
 */
import { addDays, berlinToday, berlinToUtc, type Clock } from "@studium-autopilot/core";
import { MAX_PLAN_ENTRIES, MAX_SEALED_PLAN_BYTES } from "../client/contract";
import type { Platform } from "../crypto";
import { randomId } from "../keys";
import type { PlanInboxState, PlanInboxStore, PlanWrite, PlanWriter } from "../store";
import { openPlanChange, packPlanChange, PLAN_OVERHEAD, sealPackedChange } from "./changeBlob";
import { PLAN_CHANGE_DAYS } from "./planChange";

export const PLAN_WRITES_PER_DAY = 50;
const DAY_MS = 86_400_000;
/** A refused write is tried once more on what the store holds then; a second refusal with no reason answers `busy`. */
const ATTEMPTS = 2;

export interface PlanWriterDeps {
  plans: PlanInboxStore;
  platform: Platform;
  clock: Clock;
  /** K, unwrapped under the request's access token. */
  key: Uint8Array;
  linkId: string;
  grantId: string;
}

export function planWriter(deps: PlanWriterDeps): PlanWriter {
  const { plans, platform, clock, key, linkId, grantId } = deps;

  /** This grant's newest waiting change, if it opens to exactly `json`. */
  async function same(state: PlanInboxState, json: string): Promise<boolean> {
    if (state.own === null) return false;
    const opened = await openPlanChange(platform, key, linkId, state.own.id, state.own.sealed);
    return opened.kind === "ok" && opened.json === json;
  }

  /** Why a write can't go in now, or null when it may. */
  function refusal(state: PlanInboxState, now: number, day: string, bytes: number): PlanWrite | null {
    if (state.waiting >= MAX_PLAN_ENTRIES || state.bytes + bytes > MAX_SEALED_PLAN_BYTES)
      return { kind: "full", waiting: state.waiting };
    if (state.sentToday >= PLAN_WRITES_PER_DAY)
      return { kind: "limited", retryAfter: Math.max(1, Math.ceil((berlinToUtc(addDays(day, 1), 0) - now) / 1000)) };
    return state.grantLive ? null : { kind: "ended" };
  }

  return {
    async write(change) {
      const { json, packed } = await packPlanChange(platform, change);
      const bytes = PLAN_OVERHEAD + packed.length;
      if (bytes > MAX_SEALED_PLAN_BYTES) return { kind: "tooLarge", bytes };
      // A refused write means another write or the app changed the link's changes since the read (or the grant ended): read
      // again and decide on that, so the answer is what holds then, not a guess.
      for (let attempt = 0; attempt < ATTEMPTS; attempt++) {
        const now = clock.now();
        const day = berlinToday(clock);
        const state = await plans.state(linkId, grantId, day, now);
        if (state === null) return { kind: "ended" };
        if (state.own !== null && (await same(state, json)))
          return { kind: "unchanged", id: state.own.id, expiresAt: state.own.expiresAt, waiting: state.waiting };
        const refused = refusal(state, now, day, bytes);
        if (refused !== null) return refused;
        const id = randomId(platform);
        const expiresAt = now + PLAN_CHANGE_DAYS * DAY_MS;
        const sealed = await sealPackedChange(platform, key, linkId, id, packed);
        const rules = {
          now,
          day,
          perDay: PLAN_WRITES_PER_DAY,
          maxEntries: MAX_PLAN_ENTRIES,
          maxBytes: MAX_SEALED_PLAN_BYTES,
        };
        if (await plans.put({ id, linkId, grantId, sentAt: now, expiresAt, sealed }, rules))
          return { kind: "queued", id, expiresAt, waiting: state.waiting + 1 };
      }
      return { kind: "busy" };
    },
    async waiting() {
      return (await plans.state(linkId, grantId, berlinToday(clock), clock.now()))?.waiting ?? 0;
    },
  };
}
