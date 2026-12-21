/**
 * `POST /revoke` (RFC 7009): any live token of a grant ends the whole grant, including the refresh token redeemed last (after a
 * lost answer the client still holds that one). Always 200, so the answer says nothing about which tokens exist; a token of
 * another client than the one named is left alone. A grant the app hasn't acknowledged keeps its tombstone: a phished grant that
 * read everything and revoked itself still reaches the student as "Neue Verbindung" (`endGrant`).
 */
import type { ServerDeps } from "../deps";
import { emptyResponse, type HttpRequest, type HttpResponse } from "../http";
import { hashSecret, tokenOwner } from "../keys";
import { holdsToken } from "./grantTokens";
import { formOf, repeated, single } from "./params";
import { oauthError } from "./token";

export async function revoke(deps: ServerDeps, request: HttpRequest): Promise<HttpResponse> {
  if (request.method !== "POST") return emptyResponse(405, { allow: "POST" });
  const form = formOf(request);
  if (form === null)
    return oauthError(400, "invalid_request", "Send the parameters as application/x-www-form-urlencoded.");
  // `client_id` twice names no client, which must not read as "none named", which revokes any client's token.
  if (repeated(form, "client_id")) return oauthError(400, "invalid_request", "client_id was sent more than once.");
  const token = single(form, "token") ?? "";
  const grantId = tokenOwner(token);
  const grant = grantId === null ? null : await deps.store.grant(grantId);
  const clientId = single(form, "client_id");
  if (
    grant !== null &&
    (clientId === null || clientId === grant.client.id) &&
    holdsToken(grant.tokens, await hashSecret(deps.platform, token))
  ) {
    await deps.store.endGrant(grant.id, deps.clock.now());
  }
  return emptyResponse(200);
}
