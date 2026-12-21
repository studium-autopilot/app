/**
 * `GET|POST /authorize`: the student proves the connection with the pairing code from the app. GET checks the request (client,
 * redirect, PKCE S256, MCP URL) and shows the consent page with the client's host, the sign-in sealed into its form and bound to
 * the browser by a cookie (`session.ts`): GET writes nothing to D1. POST takes the code. An error goes back to the client only
 * when it is a known client, whose own metadata document vouches for the redirect; a registered client's redirect is whatever
 * its registrant chose, so its errors are an error page, as are all before the client and redirect are checked: this server is
 * never an open redirector (RFC 9700 §4.11.2). Every redirect carries `iss` (RFC 9207).
 *
 * For a known client the page also offers to approve the sign-in in the app (`approval.ts`, `approvalWait.ts`); a registered
 * client gets the code form alone.
 *
 * Code phishing defences (docs/connector.md › Pairing): the page names who asks; the code is single use and lives 10 minutes;
 * the cookie binds the sign-in to the browser that opened it; never a lock by address (campus NAT).
 * Scopes are not checked: there is one, `read`, and a client asking for others gets it rather than an error.
 */
import type { ServerDeps } from "../deps";
import { emptyResponse, type HttpRequest, type HttpResponse } from "../http";
import { randomId, unwrapKey } from "../keys";
import { pairingLookup, pairingSecret, readPairingCode } from "../pairingCode";
import { approvable, sealApprovalToken } from "./approval";
import { clientFor, resolveClient } from "./clients";
import { LIFETIMES } from "./grantTokens";
import { cookie, formOf, queryOf, sameResource, serverOf, single, withQuery } from "./params";
import { redirectHost } from "./redirects";
import { openSession, sealSession, type AuthorizeSession } from "./session";
import { consentView, finishSignIn, page, redirect, SESSION_COOKIE } from "./signIn";
import { MAX_GRANTS } from "./token";

export const SCOPE = "read";
const CHALLENGE = /^[A-Za-z0-9_-]{43}$/;
const MAX_STATE = 500;

async function show(deps: ServerDeps, request: HttpRequest): Promise<HttpResponse> {
  const query = queryOf(request);
  if (query === null) return page(deps, { kind: "error", reason: "bad-request" });
  const resolved = await resolveClient(single(query, "client_id"), deps);
  if (resolved.kind !== "ok") return page(deps, { kind: "error", reason: "unknown-client" });
  const redirectUri = single(query, "redirect_uri");
  const client = redirectUri === null ? null : clientFor(resolved, redirectUri);
  if (client === null || redirectUri === null) return page(deps, { kind: "error", reason: "bad-redirect" });
  const state = single(query, "state");
  if ((state?.length ?? 0) > MAX_STATE || (query.get("state")?.length ?? 0) > 1)
    return page(deps, { kind: "error", reason: "bad-request", client });

  const { issuer, resource } = serverOf(request);
  const back = (error: string, description?: string) =>
    resolved.source === "metadata"
      ? redirect(withQuery(redirectUri, { error, error_description: description ?? null, state, iss: issuer }))
      : page(deps, { kind: "error", reason: "bad-request", client });
  if (single(query, "response_type") !== "code") return back("unsupported_response_type");
  const challenge = single(query, "code_challenge");
  if (single(query, "code_challenge_method") !== "S256" || challenge === null || !CHALLENGE.test(challenge)) {
    return back("invalid_request", "PKCE with S256 is required.");
  }
  const targets = query.get("resource") ?? [];
  if (targets.length > 1 || (targets.length === 1 && !sameResource(targets[0] as string, resource)))
    return back("invalid_target");

  const nonce = randomId(deps.platform);
  const expiresAt = deps.clock.now() + LIFETIMES.session;
  // A known client may be approved in the app too, while its switch is on: the request's token goes into the sign-in, which links to it.
  const target = redirectHost(redirectUri);
  const approval =
    deps.approveInApp === true && approvable(client)
      ? await sealApprovalToken(deps.platform, deps.pepper, issuer, {
          id: randomId(deps.platform),
          client: client.host,
          kind: client.kind,
          to: client.kind === "web" && target !== client.host ? target : null,
          expiresAt,
        })
      : null;
  const session: AuthorizeSession = {
    client,
    redirectUri,
    state,
    challenge,
    resource,
    scope: SCOPE,
    nonce,
    expiresAt,
    ...(approval ? { approval } : {}),
  };
  const sealed = await sealSession(deps.platform, deps.pepper, issuer, session);
  return page(deps, consentView(sealed, session, request.header("user-agent")), {
    "set-cookie": `${SESSION_COOKIE}=${nonce}; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age=${LIFETIMES.session / 1000}`,
  });
}

async function submit(deps: ServerDeps, request: HttpRequest): Promise<HttpResponse> {
  const now = deps.clock.now();
  const form = formOf(request);
  const sealed = form === null ? null : single(form, "session");
  const found =
    sealed === null ? null : await openSession(deps.platform, deps.pepper, serverOf(request).issuer, sealed, now);
  if (form === null || sealed === null || found === null || cookie(request, SESSION_COOKIE) !== found.nonce) {
    return page(deps, { kind: "error", reason: "expired" });
  }
  const { client } = found;
  // The wait page's "code instead": the form, nothing typed yet.
  if (!form.has("code")) return page(deps, consentView(sealed, found, request.header("user-agent")));

  const code = readPairingCode(single(form, "code"));
  const lookup = code === null ? null : await pairingLookup(deps.platform, deps.pepper, code);
  const pairing = lookup === null ? null : await deps.store.pairing(lookup, now);
  const places = pairing === null ? null : await deps.store.grantPlaces(pairing.linkId, MAX_GRANTS);
  if (places !== null && places.taken >= places.places)
    return page(deps, { kind: "error", reason: "full", client, places: places.places });
  const taken = pairing === null || lookup === null ? null : await deps.store.takePairing(lookup, now);
  if (taken === null || code === null)
    return page(deps, consentView(sealed, found, request.header("user-agent"), true));

  const linkKey = await unwrapKey(
    deps.platform,
    pairingSecret(deps.platform, deps.pepper, code),
    "pairing",
    taken.linkId,
    taken.key,
  );
  if (linkKey === null) return page(deps, { kind: "error", reason: "internal", client });
  return finishSignIn(deps, request, found, taken.linkId, linkKey);
}

export async function authorize(deps: ServerDeps, request: HttpRequest): Promise<HttpResponse> {
  if (request.method === "GET") return show(deps, request);
  if (request.method === "POST") return submit(deps, request);
  return emptyResponse(405, { allow: "GET, POST" });
}
