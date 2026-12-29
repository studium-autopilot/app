/**
 * The app's side of the plan inbox (`/v1/plan/:id`, the link's credential): the Lernplan changes AI clients sent, sealed under K,
 * which only the app opens. The answers that list connections name them (`plan`, oldest first), and `GET` gives one's blob, once
 * the student acknowledged the grant that sent it: a change from a connection the student hasn't confirmed is never served (a
 * phished grant's changes wait unseen, and go with Trennen). `DELETE` is the app having applied it. Only for a link whose app
 * announced it applies changes (`PLAN_HEADER`), and only from a store that keeps them.
 */
import { base64url } from "../bytes";
import { queueFor } from "../client/contract";
import type { ServerDeps } from "../deps";
import type { LinkRecord } from "../store";
import { emptyResponse, jsonResponse, type HttpResponse } from "../http";
import { isId } from "../keys";

/** The link's changes the app may apply, oldest first: `{id, connection, sent, expires}`, the connection a grant's id. */
export async function planEntriesFor(deps: ServerDeps, link: LinkRecord) {
  const listed =
    (await deps.store.plans?.listed(link.id, deps.clock.now(), queueFor(link.cards ?? false, link.pages))) ?? [];
  return listed.map((entry) => ({
    id: entry.id,
    connection: entry.grantId,
    sent: entry.sentAt,
    expires: entry.expiresAt,
  }));
}

/** `GET` or `DELETE /v1/plan/<id>` of the link already authenticated: 404 unless its app announced the plan inbox. */
export async function planRoute(deps: ServerDeps, method: string, id: string, link: LinkRecord): Promise<HttpResponse> {
  const notFound = jsonResponse(404, { error: "not_found" });
  const plans = deps.store.plans;
  // No id a store holds has another shape, so a malformed one is never looked up.
  if (!plans || !link.plan || !isId(id)) return notFound;
  const linkId = link.id;
  if (method === "DELETE") return (await plans.remove(id, linkId)) ? emptyResponse(204) : notFound;
  const entry = await plans.served(id, linkId, deps.clock.now());
  if (entry === null) return notFound;
  return jsonResponse(200, {
    id: entry.id,
    connection: entry.grantId,
    sent: entry.sentAt,
    expires: entry.expiresAt,
    sealed: base64url(entry.sealed),
  });
}
