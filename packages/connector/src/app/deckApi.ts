/**
 * The app's side of the inbox (`/v1/deck/:id`, the link's credential): the deck an AI client sent, sealed under K, which only the
 * app opens. The answers that list connections name it (`decks`), and `GET` gives its blob, once the student acknowledged the
 * grant that sent it: a deck from a connection the student hasn't confirmed is never shown (a phished grant's proposal waits
 * until the student says it was them, and goes with Trennen). `DELETE` is the student taking or discarding it.
 */
import { base64url } from "../bytes";
import type { ServerDeps } from "../deps";
import { emptyResponse, jsonResponse, type HttpResponse } from "../http";
import { isId } from "../keys";

/** The link's deck the app may show, at most one: `{id, connection, sent, expires}`, the connection a grant's id. */
export async function decksOf(deps: ServerDeps, linkId: string) {
  const listed = await deps.store.inbox.listed(linkId, deps.clock.now());
  return listed.map((deck) => ({ id: deck.id, connection: deck.grantId, sent: deck.sentAt, expires: deck.expiresAt }));
}

/** `GET` or `DELETE /v1/deck/<id>` of the link already authenticated. */
export async function deckRoute(deps: ServerDeps, method: string, id: string, linkId: string): Promise<HttpResponse> {
  const notFound = jsonResponse(404, { error: "not_found" });
  if (!isId(id)) return notFound;
  if (method === "DELETE") return (await deps.store.inbox.remove(id, linkId)) ? emptyResponse(204) : notFound;
  const deck = await deps.store.inbox.served(id, linkId, deps.clock.now());
  if (deck === null) return notFound;
  return jsonResponse(200, {
    id: deck.id,
    connection: deck.grantId,
    sent: deck.sentAt,
    expires: deck.expiresAt,
    sealed: base64url(deck.sealed),
  });
}
