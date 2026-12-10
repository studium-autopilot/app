/**
 * The text pack's routes (docs/connector.md › Document text): `PUT /v1/text` stores the pack the app sealed in place of the one
 * stored, `DELETE /v1/text` takes it away. The body is never read here: the Worker hands it on as a stream of the length it
 * declared (`HttpRequest.passed`), and the store writes it to R2, so a pack of 3 MB costs no more CPU than a heartbeat. The server
 * checks only its length and the link's limits; whether it opens is up to the tools, under K. Where the Worker keeps no text (no
 * R2 binding), both answer 503 `text_off`, unless there is nothing to delete.
 */
import { berlinToday } from "@studium-autopilot/core";
import type { ServerDeps } from "../deps";
import { emptyResponse, jsonResponse, type HttpRequest, type HttpResponse } from "../http";
import type { LinkRecord, TextStore } from "../store";
import { MAX_TEXT_PACK_BYTES, TEXT_HEADER_BYTES } from "../text/textBlob";

/** Uploads per link: one every 10 minutes and six a Berlin day; 3,000 links at that use 540,000 of R2's free million writes a month. */
export const TEXT_EVERY_MS = 10 * 60_000;
export const TEXTS_PER_DAY = 6;

const fail = (status: number, error: string, extra: Record<string, unknown> = {}, headers: Record<string, string> = {}) =>
  jsonResponse(status, { error, ...extra }, headers);
const rateLimited = (seconds: number) => fail(429, "rate_limited", { retry_after: seconds }, { "retry-after": `${seconds}` });
const textOff = () => fail(503, "text_off");
const unavailable = () => fail(503, "temporarily_unavailable", { retry_after: 60 }, { "retry-after": "60" });

/** A 429 while the link may not upload another pack yet, else null. */
function textLimit(link: LinkRecord, now: number, day: string): HttpResponse | null {
  const last = link.textAt ?? null;
  if (last !== null && now - last < TEXT_EVERY_MS) return rateLimited(Math.ceil((last + TEXT_EVERY_MS - now) / 1000));
  return link.textDay === day && (link.textsToday ?? 0) >= TEXTS_PER_DAY ? rateLimited(3600) : null;
}

/** The declared length of a body the Worker didn't hand on, for the right refusal: none 411, too large 413, else 400. */
function refusal(request: HttpRequest): HttpResponse {
  const declared = request.header("content-length");
  if (declared === null || !/^\d{1,12}$/.test(declared.trim())) return fail(411, "length_required");
  return Number(declared) > MAX_TEXT_PACK_BYTES ? fail(413, "too_large") : fail(400, "invalid_request");
}

async function put(deps: ServerDeps, text: TextStore, request: HttpRequest, link: LinkRecord): Promise<HttpResponse> {
  const body = request.passed;
  if (body === undefined) return refusal(request);
  if (body.length > MAX_TEXT_PACK_BYTES) return fail(413, "too_large");
  if (body.length <= TEXT_HEADER_BYTES) return fail(400, "invalid_request");
  const now = deps.clock.now();
  const day = berlinToday(deps.clock);
  const limited = textLimit(link, now, day);
  if (limited !== null) return limited;
  if (!(await text.claim(link.id, body.length, now, { day, every: TEXT_EVERY_MS, perDay: TEXTS_PER_DAY }))) {
    // Refused as it was written: the link is gone, or another upload went in a moment before.
    const current = await deps.store.link(link.id);
    return current === null ? fail(404, "not_found") : (textLimit(current, now, day) ?? rateLimited(TEXT_EVERY_MS / 1000));
  }
  if (!(await text.put(link.id, body))) {
    // The row already names this upload: whatever R2 holds now (the last pack, or nothing) isn't it, so neither stays named,
    // and the app may send it again at once instead of after `TEXT_EVERY_MS`.
    if (!(await text.remove([link.id]))) deps.alert?.({ alert: "failed", endpoint: "/v1/text" });
    await text.clear(link.id);
    return unavailable();
  }
  // Deleted while it was written (Alle trennen und löschen, or switched off): the object goes again, so none outlives its row.
  const after = await deps.store.link(link.id);
  if (after === null || (after.textAt ?? null) === null) {
    if (!(await text.remove([link.id]))) deps.alert?.({ alert: "failed", endpoint: "/v1/text" });
    if (after === null) return fail(404, "not_found");
  }
  return jsonResponse(200, { at: now });
}

async function remove(text: TextStore, link: LinkRecord): Promise<HttpResponse> {
  if (!(await text.remove([link.id]))) return unavailable();
  if ((link.textAt ?? null) !== null) await text.clear(link.id);
  return emptyResponse(204);
}

/** `PUT` and `DELETE /v1/text` for the link the credential named. */
export function textRoute(deps: ServerDeps, request: HttpRequest, link: LinkRecord): Promise<HttpResponse> {
  const text = deps.store.text;
  if (!text) return Promise.resolve(request.method === "DELETE" && (link.textAt ?? null) === null ? emptyResponse(204) : textOff());
  return request.method === "PUT" ? put(deps, text, request, link) : remove(text, link);
}

/** Before `DELETE /v1/link` deletes the rows: the link's pack, so no object outlives its link. False: it couldn't be deleted. */
export async function removeTextOf(deps: ServerDeps, linkId: string): Promise<boolean> {
  return deps.store.text ? deps.store.text.remove([linkId]) : true;
}
