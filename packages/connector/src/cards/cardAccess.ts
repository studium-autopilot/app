/**
 * What a token of a link that uploads its cards gets for the card tools: the pack read from the store and opened under K, per
 * call. The calls and R2's reads count with the documents' (`text/textAccess.ts`, `text/readBudget.ts`): one student's day, and
 * everyone's together.
 */
import type { CardsLoad, PackObjects } from "../storeContent";
import { takePackRead, type PackReadDeps } from "../text/textAccess";
import { openCardPack } from "./readCardPack";

export function cardLoader(deps: PackReadDeps & { cards: PackObjects }): () => Promise<CardsLoad> {
  const { cards, platform, key, link } = deps;
  return async () => {
    if ((link.cardsAt ?? null) === null) return { kind: "none" };
    const refused = await takePackRead(deps);
    if (refused !== null) return refused;
    const stored = await cards.get(link.id, link.cardsBytes ?? 0);
    if (stored === null) return { kind: "none" };
    const pack = await openCardPack(platform, key, link.id, stored);
    return pack === null ? { kind: "unreadable" } : { kind: "ok", pack };
  };
}
