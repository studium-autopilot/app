/**
 * The packs' routes (docs/connector.md): `PUT /v1/text` and `PUT /v1/cards` store the pack the app sealed in place of the one
 * stored, `DELETE` takes it away. The body is never read here: the Worker hands it on as a stream of the length it declared
 * (`HttpRequest.passed`), and the store writes it to R2, so a pack of 3 MB costs no more CPU than a heartbeat. The server checks
 * only its length and the limits: each link's own, and what everyone's uploads together ask of R2 a day. Whether it opens is up to
 * the tools, under K. Where the Worker keeps no packs (no R2 binding), both answer 503 (`text_off`, `cards_off`), unless there is
 * nothing to delete.
 */
import { berlinToday } from "@studium-autopilot/core";
import { MAX_CARD_PACK_BYTES } from "../cards/cardPackCaps";
import type { ServerDeps } from "../deps";
import {
  emptyResponse,
  failResponse as fail,
  jsonResponse,
  lengthRefusal,
  retryResponse,
  type HttpRequest,
  type HttpResponse,
} from "../http";
import type { LinkRecord, PackStore, TextStore } from "../store";
import { readsAgainIn } from "../text/readBudget";
import { MAX_TEXT_PACK_BYTES, TEXT_HEADER_BYTES } from "../text/textBlob";

const DAY_MS = 86_400_000;
/**
 * Uploads of packs a UTC day, every link's together: 31 days at it are 620,000 of the million writes a month R2 gives free, beside the
 * files' and the relay's (docs/connector.md › Limits). It holds the free tier, so a link's own limits need only stop a loop.
 */
export const PACK_WRITES_PER_DAY = 20_000;

interface PackKind {
  path: "/v1/text" | "/v1/cards";
  off: "text_off" | "cards_off";
  max: number;
  /** Uploads per link: one every `every` ms and `perDay` a Berlin day. */
  every: number;
  perDay: number;
  store(deps: ServerDeps): PackStore | undefined;
  row(link: LinkRecord): { at: number | null; day: string | null; today: number };
}

export const TEXT_PACK: PackKind = {
  path: "/v1/text",
  off: "text_off",
  max: MAX_TEXT_PACK_BYTES,
  every: 10 * 60_000,
  perDay: 12,
  store: (deps) => deps.store.text,
  row: (link) => ({ at: link.textAt ?? null, day: link.textDay ?? null, today: link.textsToday ?? 0 }),
};
/** Oftener than the text: it changes with every session, and an assistant looks at once for what it just changed. */
export const CARD_PACK: PackKind = {
  path: "/v1/cards",
  off: "cards_off",
  max: MAX_CARD_PACK_BYTES,
  every: 2 * 60_000,
  perDay: 24,
  store: (deps) => deps.store.cards,
  row: (link) => ({ at: link.cardsAt ?? null, day: link.cardsDay ?? null, today: link.cardsToday ?? 0 }),
};
const KINDS = [TEXT_PACK, CARD_PACK];

export const isPackRoute = (method: string, path: string): boolean =>
  (method === "PUT" || method === "DELETE") && KINDS.some((kind) => kind.path === path);

const rateLimited = (seconds: number) => retryResponse(429, "rate_limited", seconds);
const unavailable = () => retryResponse(503, "temporarily_unavailable", 60);

/** A 429 while the link may not upload another such pack yet, else null. */
function packLimit(kind: PackKind, link: LinkRecord, now: number, day: string): HttpResponse | null {
  const last = kind.row(link);
  if (last.at !== null && now - last.at < kind.every)
    return rateLimited(Math.ceil((last.at + kind.every - now) / 1000));
  return last.day === day && last.today >= kind.perDay ? rateLimited(3600) : null;
}

async function put(
  deps: ServerDeps,
  kind: PackKind,
  stores: { packs: PackStore; counts: TextStore },
  request: HttpRequest,
  link: LinkRecord,
): Promise<HttpResponse> {
  const { packs, counts } = stores;
  const body = request.passed;
  if (body === undefined) return lengthRefusal(request, kind.max);
  if (body.length > kind.max) return fail(413, "too_large");
  if (body.length <= TEXT_HEADER_BYTES) return fail(400, "invalid_request");
  const now = deps.clock.now();
  const day = berlinToday(deps.clock);
  const limited = packLimit(kind, link, now, day);
  if (limited !== null) return limited;
  if (!(await counts.reserveWrite(Math.floor(now / DAY_MS), PACK_WRITES_PER_DAY)))
    return rateLimited(readsAgainIn(now));
  const failed = () => deps.alert?.({ alert: "failed", endpoint: kind.path });
  if (!(await packs.claim(link.id, body.length, now, { day, every: kind.every, perDay: kind.perDay }))) {
    // Refused as it was written: the link is gone, or another upload went in a moment before.
    const current = await deps.store.link(link.id);
    return current === null
      ? fail(404, "not_found")
      : (packLimit(kind, current, now, day) ?? rateLimited(kind.every / 1000));
  }
  if (!(await packs.put(link.id, body))) {
    // The row already names this upload: whatever R2 holds now (the last pack, or nothing) isn't it, so neither stays named,
    // and the app may send it again at once instead of after `every`.
    if (!(await packs.remove([link.id]))) failed();
    await packs.clear(link.id);
    return unavailable();
  }
  // Deleted while it was written (Alle trennen und löschen, or switched off): the object goes again, so none outlives its row.
  const after = await deps.store.link(link.id);
  if (after === null || kind.row(after).at === null) {
    if (!(await packs.remove([link.id]))) failed();
    if (after === null) return fail(404, "not_found");
  }
  return jsonResponse(200, { at: now });
}

async function remove(kind: PackKind, packs: PackStore, link: LinkRecord): Promise<HttpResponse> {
  if (!(await packs.remove([link.id]))) return unavailable();
  if (kind.row(link).at !== null) await packs.clear(link.id);
  return emptyResponse(204);
}

/** `PUT` and `DELETE` of a pack (`isPackRoute`) for the link the credential named. */
export async function packRoute(
  deps: ServerDeps,
  request: HttpRequest,
  path: string,
  link: LinkRecord,
): Promise<HttpResponse> {
  const kind = path === CARD_PACK.path ? CARD_PACK : TEXT_PACK;
  const packs = kind.store(deps);
  const counts = deps.store.text;
  if (!packs || !counts)
    return request.method === "DELETE" && kind.row(link).at === null ? emptyResponse(204) : fail(503, kind.off);
  if (request.method === "DELETE") return remove(kind, packs, link);
  // Cards only from an app that announced its student agreed to send them.
  if (kind === CARD_PACK && !link.cards) return fail(403, "forbidden");
  return put(deps, kind, { packs, counts }, request, link);
}

/** Deletes these links' packs before their rows, so no object outlives its link. False: one couldn't be deleted. */
export async function removePacksOf(
  store: Pick<ServerDeps["store"], "text" | "cards">,
  linkIds: readonly string[],
): Promise<boolean> {
  const texts = store.text ? await store.text.remove(linkIds) : true;
  const cards = store.cards ? await store.cards.remove(linkIds) : true;
  return texts && cards;
}
