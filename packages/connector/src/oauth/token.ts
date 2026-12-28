/**
 * `POST /token` (RFC 6749 §4.1.3, §6; OAuth 2.1): public clients, PKCE S256, rotating refresh tokens. The client is `client_id` or
 * a JWT assertion's subject (`clientAssertion.ts`). An authorization code is spent by its first use whatever follows, lives 60
 * seconds, and only its client, redirect, MCP URL and verifier redeem it. K comes unwrapped from the code and is wrapped again
 * under the new tokens; a grant is written only while its link has fewer than `MAX_GRANTS` (or its own cap). Refreshing follows `grantTokens.ts`;
 * two refreshes at once are told apart by the grant's version. No lock on failures: nothing here can be guessed (256-bit
 * secrets, PKCE), and a lock would only stop the real client.
 */
import { berlinToday } from "@studium-autopilot/core";
import { base64url } from "../bytes";
import type { ServerDeps } from "../deps";
import { jsonResponse, type HttpRequest, type HttpResponse } from "../http";
import { hashSecret, randomId, tokenOwner, unwrapKey } from "../keys";
import type { GrantRecord } from "../store";
import { requestClient } from "./clientAssertion";
import { issueTokens, LIFETIMES, matchRefresh } from "./grantTokens";
import { formOf, sameResource, serverOf, single, type Params } from "./params";

/**
 * Grants per link: one student's Claude, ChatGPT and Claude Code, each perhaps on two computers. A link may have its own cap, set by hand (`LinkRecord.maxGrants`,
 * docs/connector.md).
 */
export const MAX_GRANTS = 6;
const VERIFIER = /^[A-Za-z0-9._~-]{43,128}$/;
/** Tries when another refresh of the same grant wrote first. */
const RETRIES = 3;
/**
 * Refreshes per grant and Berlin day. A client refreshes about once an hour (the access token's life), a few more after lost
 * answers; each refresh writes a row, and anyone may get a grant of their own link (docs/connector.md › Limits).
 */
const REFRESHES_PER_DAY = 100;

const NO_STORE = { "cache-control": "no-store", pragma: "no-cache" };
export const oauthError = (
  status: number,
  error: string,
  description?: string,
  headers: Readonly<Record<string, string>> = {},
): HttpResponse =>
  jsonResponse(
    status,
    { error, ...(description ? { error_description: description } : {}) },
    { ...NO_STORE, ...headers },
  );

async function exchangeCode(deps: ServerDeps, form: Params, resource: string): Promise<HttpResponse> {
  const now = deps.clock.now();
  const code = single(form, "code");
  if (code === null) return oauthError(400, "invalid_request", "code is required.");
  const record = await deps.store.takeAuthorizationCode(await hashSecret(deps.platform, code));
  if (record === null || record.expiresAt <= now) return oauthError(400, "invalid_grant");
  // The redirect the code was sent to, always: OAuth 2.1 requires it whenever the authorization request named one, as every one here does.
  if (requestClient(deps.platform, form) !== record.client.id || single(form, "redirect_uri") !== record.redirectUri) {
    return oauthError(400, "invalid_grant");
  }
  if (record.resource !== resource) return oauthError(400, "invalid_grant");
  const target = form.get("resource");
  if (target !== undefined && (target.length !== 1 || !sameResource(target[0] as string, resource)))
    return oauthError(400, "invalid_target");
  const verifier = single(form, "code_verifier") ?? "";
  const challenge = base64url(await deps.platform.crypto.sha256(deps.platform.utf8Encode(verifier)));
  if (!VERIFIER.test(verifier) || challenge !== record.challenge) return oauthError(400, "invalid_grant");
  const key = await unwrapKey(
    deps.platform,
    deps.platform.utf8Encode(code),
    "authorization",
    record.linkId,
    record.key,
  );
  if (key === null) return oauthError(400, "invalid_grant");

  const id = randomId(deps.platform);
  const issued = await issueTokens(deps.platform, { id, scope: record.scope }, key, null, now);
  const grant: GrantRecord = {
    id,
    linkId: record.linkId,
    client: record.client,
    resource: record.resource,
    scope: record.scope,
    createdAt: now,
    refreshExpiresAt: issued.refreshExpiresAt,
    refreshedAt: now,
    acknowledgedAt: null,
    endedAt: null,
    version: 0,
    refreshDay: null,
    refreshesToday: 0,
    tokens: issued.tokens,
  };
  if (!(await deps.store.createGrant(grant, MAX_GRANTS)))
    return oauthError(400, "invalid_grant", "The student has the most connections already.");
  return jsonResponse(200, issued.response, NO_STORE);
}

async function refresh(deps: ServerDeps, form: Params, resource: string): Promise<HttpResponse> {
  const token = single(form, "refresh_token") ?? "";
  const grantId = tokenOwner(token);
  if (grantId === null) return oauthError(400, "invalid_grant");
  const hash = await hashSecret(deps.platform, token);
  for (let attempt = 0; attempt < RETRIES; attempt++) {
    const now = deps.clock.now();
    const grant = await deps.store.grant(grantId);
    if (grant === null || grant.endedAt !== null || grant.client.id !== requestClient(deps.platform, form))
      return oauthError(400, "invalid_grant");
    const target = form.get("resource");
    if (
      grant.resource !== resource ||
      (target !== undefined && (target.length !== 1 || !sameResource(target[0] as string, resource)))
    ) {
      return oauthError(400, "invalid_target");
    }
    const match = matchRefresh(grant.tokens, hash, now);
    if (match.kind === "invalid") return oauthError(400, "invalid_grant");
    if (match.kind === "reused") {
      await deps.store.endGrant(grant.id, now);
      return oauthError(400, "invalid_grant");
    }
    // Not invalid_grant: the token stays good, and a client keeps it for later (MCP's SDK drops it on invalid_grant).
    const day = berlinToday(deps.clock);
    if (grant.refreshDay === day && grant.refreshesToday >= REFRESHES_PER_DAY) {
      return oauthError(429, "temporarily_unavailable", "Too many refreshes today; try again later.", {
        "retry-after": "3600",
      });
    }
    const key = await unwrapKey(deps.platform, deps.platform.utf8Encode(token), "refresh", grant.id, match.slot.key);
    if (key === null) return oauthError(400, "invalid_grant");
    const issued =
      match.kind === "current"
        ? await issueTokens(deps.platform, grant, key, grant.tokens, now, {
            redeemed: { ...match.slot, expiresAt: now + LIFETIMES.refreshIdle, replays: 0 },
          })
        : await issueTokens(deps.platform, grant, key, grant.tokens, now, {
            alongside: true,
            redeemed: { ...match.slot, replays: match.slot.replays + 1 },
          });
    if (await deps.store.updateTokens(grant, issued.tokens, issued.refreshExpiresAt, now, day))
      return jsonResponse(200, issued.response, NO_STORE);
  }
  return oauthError(503, "temporarily_unavailable");
}

export async function token(deps: ServerDeps, request: HttpRequest): Promise<HttpResponse> {
  if (request.method !== "POST") return oauthError(405, "invalid_request");
  const form = formOf(request);
  if (form === null)
    return oauthError(400, "invalid_request", "Send the parameters as application/x-www-form-urlencoded.");
  const { resource } = serverOf(request);
  switch (single(form, "grant_type")) {
    case "authorization_code":
      return exchangeCode(deps, form, resource);
    case "refresh_token":
      return refresh(deps, form, resource);
    default:
      return oauthError(400, "unsupported_grant_type");
  }
}
