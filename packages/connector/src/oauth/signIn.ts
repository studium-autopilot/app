/**
 * What the two ways to finish a sign-in share (`authorize.ts`, the code; `approvalWait.ts`, the app's answer): the consent page
 * for a sealed sign-in, the redirect back to the client, and the authorization code that ends it. A sign-in ends the same way
 * either way: an authorization code with K wrapped under it, the redirect with `code`, `state` and `iss`, and the cookie cleared.
 */
import type { PageView, ServerDeps } from "../deps";
import { emptyResponse, type HttpResponse, type HttpRequest } from "../http";
import { hashSecret, randomSecret, wrapKey } from "../keys";
import { LIFETIMES } from "./grantTokens";
import { serverOf, withQuery } from "./params";
import { redirectHost, redirectOrigin } from "./redirects";
import { appOpenLink } from "./approval";
import type { AuthorizeSession } from "./session";

export const SESSION_COOKIE = "__Host-sa-session";
/** The cookie's end: a finished sign-in can't be finished again from this browser. */
export const CLEARED_COOKIE = `${SESSION_COOKIE}=; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age=0`;
export const WAIT_PATH = "/authorize/wait";

export function page(deps: ServerDeps, view: PageView, headers: Readonly<Record<string, string>> = {}): HttpResponse {
  const rendered = deps.renderPage(view);
  return { ...rendered, headers: { ...rendered.headers, ...headers } };
}

/** The address of the wait for the app's answer: the sealed sign-in in its query, which only the cookie's browser finishes. */
export const waitAddress = (sealed: string): string => `${WAIT_PATH}?session=${encodeURIComponent(sealed)}`;

/** Where a known web client's access goes, when that isn't its own host. */
function elsewhere(session: Pick<AuthorizeSession, "client" | "redirectUri">): { redirectHost?: string } {
  const target = redirectHost(session.redirectUri);
  return session.client.kind === "web" && target !== session.client.host ? { redirectHost: target } : {};
}

/**
 * The code form for the sealed sign-in, with the way to approve it in the app where the client may be approved there; `userAgent`
 * picks the link that opens the app on this device (`appOpenLink`).
 */
export function consentView(
  sealed: string,
  session: Pick<AuthorizeSession, "client" | "redirectUri" | "approval">,
  userAgent: string | null,
  wrongCode = false,
): PageView {
  return {
    kind: "consent",
    session: sealed,
    client: session.client,
    formAction: redirectOrigin(session.redirectUri),
    ...elsewhere(session),
    ...(session.approval
      ? { approve: { wait: waitAddress(sealed), open: appOpenLink(session.approval, userAgent) } }
      : {}),
    ...(wrongCode ? { wrongCode: true as const } : {}),
  };
}

/** The wait page's parts that come from the sign-in. */
export const signInView = (sealed: string, session: Pick<AuthorizeSession, "client" | "redirectUri">) => ({
  session: sealed,
  client: session.client,
  formAction: redirectOrigin(session.redirectUri),
  ...elsewhere(session),
});

export const redirect = (location: string, headers: Readonly<Record<string, string>> = {}) =>
  emptyResponse(302, { location, "referrer-policy": "no-referrer", ...headers });

/** The sign-in finished for `linkId`: an authorization code with K wrapped under it, and the redirect that carries it. */
export async function finishSignIn(
  deps: ServerDeps,
  request: HttpRequest,
  session: AuthorizeSession,
  linkId: string,
  linkKey: Uint8Array,
): Promise<HttpResponse> {
  const now = deps.clock.now();
  const authorization = randomSecret(deps.platform);
  const stored = await deps.store.putAuthorizationCode(await hashSecret(deps.platform, authorization), {
    client: session.client,
    redirectUri: session.redirectUri,
    challenge: session.challenge,
    resource: session.resource,
    scope: session.scope,
    linkId,
    key: await wrapKey(deps.platform, deps.platform.utf8Encode(authorization), "authorization", linkId, linkKey),
    expiresAt: now + LIFETIMES.authorizationCode,
  });
  if (!stored) return page(deps, { kind: "error", reason: "unlinked", client: session.client });
  const location = withQuery(session.redirectUri, {
    code: authorization,
    state: session.state,
    iss: serverOf(request).issuer,
  });
  return redirect(location, { "set-cookie": CLEARED_COOKIE });
}
