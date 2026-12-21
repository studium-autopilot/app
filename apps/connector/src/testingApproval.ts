/**
 * Test support for approving a sign-in in the app (docs/connector.md › Approving in the app), imported only by tests: the
 * browser's side (the consent page, its wait page with the cookie it holds or another) and the app's (the request it was opened
 * with, its answer), so each test reads as the flow it checks.
 */
import type { HttpResponse } from "@studium-autopilot/connector";
import {
  appCall,
  authorizeQuery,
  base64url,
  cookieOf,
  openConsent,
  pkce,
  request,
  type Pairing,
  type TestLink,
  type TestServer,
} from "./testing";

/** A sign-in opened in the browser: its sealed session, the wait page's address and the pairing it is for. */
export interface OpenSignIn {
  session: string;
  wait: string;
  pairing: Pairing;
  consent: HttpResponse;
}

/** `GET /authorize` for `pairing`; the consent page must offer the app's way. */
export async function openSignIn(
  server: TestServer,
  pairing = pkce(),
  extra: Record<string, string> = {},
): Promise<OpenSignIn> {
  const { response, session } = await openConsent(server, authorizeQuery(pairing, extra));
  const wait = /<a class="button" href="([^"]+)" data-open="[^"]+">In der App bestätigen<\/a>/
    .exec(response.body)?.[1]
    ?.replace(/&amp;/g, "&");
  if (session === null || wait === undefined) throw new Error(`no approval on the consent page: ${response.status}`);
  return { session, wait, pairing, consent: response };
}

/** The wait page as the browser that opened the sign-in asks it, or with another `cookie`; `userAgent` for the button's link. */
export const waitPage = (server: TestServer, signIn: OpenSignIn, init: { cookie?: string; userAgent?: string } = {}) =>
  server.connector.fetch(
    request({
      path: signIn.wait,
      headers: {
        cookie: `__Host-sa-session=${init.cookie ?? cookieOf(signIn.session) ?? ""}`,
        ...(init.userAgent ? { "user-agent": init.userAgent } : {}),
      },
    }),
  );

/** The request token the wait page links to (its button's `studiumautopilot://approve/<token>`). */
export async function tokenOf(server: TestServer, signIn: OpenSignIn): Promise<string> {
  const page = await waitPage(server, signIn);
  const token = /href="studiumautopilot:\/\/approve\/([A-Za-z0-9_-]+)"/.exec(page.body)?.[1];
  if (token === undefined) throw new Error(`no token on the wait page: ${page.status}`);
  return token;
}

/** `POST /v1/link/approval`: what the app is shown for `token`. */
export const askApproval = (server: TestServer, link: TestLink, token: string) =>
  appCall(server, link, "POST", "/v1/link/approval", { body: JSON.stringify({ token }) });

/** `POST /v1/link/approval/answer`: `yes` with the link's K, as a code request sends it, or `no`. */
export const answerApproval = (
  server: TestServer,
  link: TestLink,
  token: string,
  answer: "yes" | "no",
  key = link.key,
) =>
  appCall(server, link, "POST", "/v1/link/approval/answer", {
    body: JSON.stringify({ token, answer, ...(answer === "yes" ? { key: base64url(key) } : {}) }),
  });
