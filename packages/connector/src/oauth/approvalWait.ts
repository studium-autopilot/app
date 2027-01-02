/**
 * The browser's side of approving in the app (docs/connector.md). `GET /authorize/wait?session=…` is the
 * page that waits: it carries the sealed sign-in and works only with the cookie of the browser that opened it, as the code form
 * does. Until the app answers it shows the QR code (a computer) or the button that opens the app (a phone), and reloads itself
 * (`<meta http-equiv="refresh">`: the page has no script); then it finishes as a typed code would, or, after Nein, sends the
 * client `access_denied`. `GET /approve/<token>` is the link opened in a browser rather than the app: a button that opens it there.
 * Neither writes anything until a yes is taken.
 */
import type { ServerDeps } from "../deps";
import { emptyResponse, type HttpRequest, type HttpResponse } from "../http";
import { unwrapKey } from "../keys";
import { appOpenLink, approvalLink, approvalLookup, approvalSecret, openApprovalToken } from "./approval";
import { LIFETIMES } from "./grantTokens";
import { cookie, queryOf, serverOf, single, withQuery } from "./params";
import { openSession } from "./session";
import { CLEARED_COOKIE, finishSignIn, page, redirect, SESSION_COOKIE, signInView, waitAddress } from "./signIn";
import { MAX_GRANTS } from "./token";

/**
 * How soon the wait page asks again: every 3 s for the sign-in's first 2 minutes, then every 10 s. A page left open costs at most
 * 88 requests (one D1 read each, no write) in its 10 minutes, and a student coming back from the app waits a moment at most.
 */
export const WAIT_REFRESH = { soon: 3, later: 10, soonFor: 2 * 60_000 } as const;

const expired = (deps: ServerDeps) => page(deps, { kind: "error", reason: "expired" });

export async function approvalWait(deps: ServerDeps, request: HttpRequest): Promise<HttpResponse> {
  if (request.method !== "GET") return emptyResponse(405, { allow: "GET" });
  const now = deps.clock.now();
  const { issuer } = serverOf(request);
  const query = queryOf(request);
  const sealed = query === null ? null : single(query, "session");
  const found = sealed === null ? null : await openSession(deps.platform, deps.pepper, issuer, sealed, now);
  // Only the browser that opened the sign-in: its cookie is the nonce sealed into it.
  if (sealed === null || found?.approval === undefined || cookie(request, SESSION_COOKIE) !== found.nonce)
    return expired(deps);
  const token = await openApprovalToken(deps.platform, deps.pepper, issuer, found.approval);
  if (token === null) return expired(deps);
  const lookup = await approvalLookup(deps.platform, deps.pepper, token.id);
  const answer = await deps.store.approvals.get(lookup, now);

  if (answer === null) {
    const started = found.expiresAt - LIFETIMES.session;
    const refresh = now - started < WAIT_REFRESH.soonFor ? WAIT_REFRESH.soon : WAIT_REFRESH.later;
    const browser = request.header("user-agent");
    return page(deps, {
      kind: "approval-wait",
      ...signInView(sealed, found),
      wait: waitAddress(sealed),
      refresh,
      link: approvalLink(issuer, found.approval),
      open: appOpenLink(found.approval, browser),
      windows: /\bWindows NT\b/.test(browser ?? ""),
    });
  }
  // Only known clients get here, whose own metadata document vouches for the redirect: Nein goes back to the client.
  if (answer.answer === "no") {
    const location = withQuery(found.redirectUri, {
      error: "access_denied",
      error_description: "Declined in the app.",
      state: found.state,
      iss: issuer,
    });
    return redirect(location, { "set-cookie": CLEARED_COOKIE });
  }
  if (answer.answer === "used" || answer.key === null) return expired(deps);
  const places = await deps.store.grantPlaces(answer.linkId, MAX_GRANTS);
  if (places.taken >= places.places)
    return page(deps, { kind: "error", reason: "full", client: found.client, places: places.places });
  // Of two requests of this browser at once, one takes the yes; the other is told the sign-in is over.
  if (!(await deps.store.approvals.take(lookup, answer.key, now))) return expired(deps);
  const linkKey = await unwrapKey(
    deps.platform,
    approvalSecret(deps.platform, deps.pepper, token.id),
    "approval",
    answer.linkId,
    answer.key,
  );
  if (linkKey === null) return page(deps, { kind: "error", reason: "internal", client: found.client });
  return finishSignIn(deps, request, found, answer.linkId, linkKey);
}

/** `GET /approve/<token>` in a browser: the app isn't on this device, or the system didn't hand it the link. */
export async function approvalOpen(deps: ServerDeps, request: HttpRequest, token: string): Promise<HttpResponse> {
  if (request.method !== "GET") return emptyResponse(405, { allow: "GET" });
  const opened = await openApprovalToken(deps.platform, deps.pepper, serverOf(request).issuer, token);
  if (opened === null || opened.expiresAt <= deps.clock.now()) return expired(deps);
  const client = { kind: opened.kind, host: opened.client };
  return page(deps, {
    kind: "approval-open",
    client,
    ...(opened.to ? { redirectHost: opened.to } : {}),
    open: appOpenLink(token, request.header("user-agent")),
  });
}
