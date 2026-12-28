/**
 * What a token of a link with a text pack gets for the text tools (docs/connector.md): the pack read from the
 * store and opened under K, per call. Each call costs a few of R2's reads (the head, then the shards or parts it needs), which
 * Cloudflare bills past the free tier. A link's calls are counted in the isolate's memory, approximate as the other limits there
 * are (`limits.ts`): a runaway agent stops at `TEXT_CALLS_PER_DAY`, a determined one across isolates doesn't. What keeps R2 free
 * is the day's reads of everyone together, counted in the store (`readBudget.ts`).
 */
import type { Clock } from "@studium-autopilot/core";
import type { Platform } from "../crypto";
import { createLimiter, type Limiter } from "../limits";
import type { CardsLoad, LinkRecord, TextLoad, TextStore } from "../store";
import { readsAgainIn, type ReadBudget } from "./readBudget";
import { openTextPack } from "./readTextPack";

/**
 * Calls per link in 24 hours that read a pack, the documents' and the cards' together: an agent that works through a semester's
 * scripts, at most about 4,200 of R2's reads.
 */
export const TEXT_CALLS_PER_DAY = 600;
const DAY_MS = 86_400_000;

/** The isolate's count of text calls per link. */
export const textCallLimiter = (): Limiter => createLimiter([{ windowMs: DAY_MS, max: TEXT_CALLS_PER_DAY }]);

export interface PackReadDeps {
  text: TextStore;
  platform: Platform;
  clock: Clock;
  key: Uint8Array;
  link: LinkRecord;
  calls: Limiter;
  reads: ReadBudget;
}

/** Counts one call that reads a pack; why it may not, or null. */
export async function takePackRead({
  text,
  clock,
  link,
  calls,
  reads,
}: PackReadDeps): Promise<Extract<TextLoad & CardsLoad, { kind: "limited" | "spent" }> | null> {
  const now = clock.now();
  const taken = calls.take(link.id, now);
  if (!taken.ok) return { kind: "limited", retryAfter: taken.retryAfter };
  return (await reads.take(text, now)) ? null : { kind: "spent", retryAfter: readsAgainIn(now) };
}

export function textLoader(deps: PackReadDeps): () => Promise<TextLoad> {
  const { text, platform, key, link } = deps;
  return async () => {
    const refused = await takePackRead(deps);
    if (refused !== null) return refused;
    const stored = await text.get(link.id, link.textBytes ?? 0);
    if (stored === null) return { kind: "none" };
    const pack = await openTextPack(platform, key, link.id, stored);
    return pack === null ? { kind: "unreadable" } : { kind: "ok", pack };
  };
}
