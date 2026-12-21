/** OAuth pairing, PKCE consent, MCP tool call, and connected-student helpers for connector tests. */
/**
 * Test support, imported only by tests: the connector on a real D1 (Miniflare's, in memory: no `.wrangler` folder), the real
 * pages, a clock the test moves, client metadata documents served from a map, and the app's and an AI client's side of linking
 * and pairing, so each test reads as the flow it checks.
 */
import { createHash, randomBytes } from "node:crypto";

import { type HttpResponse } from "@studium-autopilot/connector";

import {
  CLAUDE,
  CLAUDE_CALLBACK,
  ORIGIN,
  appCall,
  form,
  json,
  linkDevice,
  newCode,
  query,
  request,
  upload,
  type TestLink,
  type TestServer,
} from "./testing";

export interface Pairing {
  clientId: string;
  redirectUri: string;
  verifier: string;
  challenge: string;
  state: string;
}

export function pkce(clientId = CLAUDE, redirectUri = CLAUDE_CALLBACK): Pairing {
  const verifier = randomBytes(32).toString("base64url");
  return {
    clientId,
    redirectUri,
    verifier,
    challenge: createHash("sha256").update(verifier).digest("base64url"),
    state: randomBytes(8).toString("hex"),
  };
}

export function authorizeQuery(pairing: Pairing, extra: Record<string, string> = {}): Record<string, string> {
  return {
    response_type: "code",
    client_id: pairing.clientId,
    redirect_uri: pairing.redirectUri,
    state: pairing.state,
    code_challenge: pairing.challenge,
    code_challenge_method: "S256",
    resource: `${ORIGIN}/mcp`,
    ...extra,
  };
}

/** The browser's cookie for each consent page's session. */
const cookies = new Map<string, string>();

/** GET /authorize: the consent page's session (the form's field; the browser keeps its cookie), or the response when there is none. */
export async function openConsent(
  server: TestServer,
  values: Record<string, string>,
): Promise<{ response: HttpResponse; session: string | null }> {
  const response = await server.connector.fetch(request({ path: `/authorize${query(values)}` }));
  const session = /name="session" value="([^"]+)"/.exec(response.body)?.[1] ?? null;
  const cookie = /^__Host-sa-session=([^;]*)/.exec(response.headers["set-cookie"] ?? "")?.[1];
  if (session !== null && cookie !== undefined) cookies.set(session, cookie);
  return { response, session };
}

/** The cookie the browser that opened `session` holds. */
export const cookieOf = (session: string): string | undefined => cookies.get(session);

/** POST /authorize from the browser that opened `session`, or with another `cookie`. */
export const submitCode = (
  server: TestServer,
  session: string,
  code: string,
  cookie = cookies.get(session) ?? session,
) =>
  server.connector.fetch(
    request({
      method: "POST",
      path: "/authorize",
      headers: { "content-type": "application/x-www-form-urlencoded", cookie: `__Host-sa-session=${cookie}` },
      body: form({ session, code }),
    }),
  );

/** The parameters of a redirect's query. */
export function redirectParams(response: HttpResponse): Record<string, string> {
  const location = response.headers.location ?? "";
  return Object.fromEntries(new URLSearchParams(location.slice(location.indexOf("?") + 1)));
}

export const tokenCall = (server: TestServer, values: Record<string, string>) =>
  server.connector.fetch(
    request({
      method: "POST",
      path: "/token",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: form(values),
    }),
  );

/** The whole flow for `pairing` with `code`: the token response. */
export async function connect(
  server: TestServer,
  code: string,
  pairing = pkce(),
): Promise<{ access_token: string; refresh_token: string; pairing: Pairing }> {
  const { session } = await openConsent(server, authorizeQuery(pairing));
  if (session === null) throw new Error("no consent page");
  const redirect = await submitCode(server, session, code);
  const params = redirectParams(redirect);
  if (!params.code) throw new Error(`no code: ${redirect.status} ${redirect.body.slice(0, 200)}`);
  const response = await tokenCall(server, {
    grant_type: "authorization_code",
    code: params.code,
    client_id: pairing.clientId,
    redirect_uri: pairing.redirectUri,
    code_verifier: pairing.verifier,
    resource: `${ORIGIN}/mcp`,
  });
  if (response.status !== 200) throw new Error(`token: ${response.status} ${response.body}`);
  return { ...(json(response) as { access_token: string; refresh_token: string }), pairing };
}

export const mcpCall = (server: TestServer, token: string, body: unknown) =>
  server.connector.fetch(
    request({
      method: "POST",
      path: "/mcp",
      headers: {
        authorization: `Bearer ${token}`,
        "content-type": "application/json",
        "mcp-protocol-version": "2025-06-18",
      },
      body: JSON.stringify(body),
    }),
  );

export const toolCall = (server: TestServer, token: string, name: string, args: Record<string, unknown> = {}) =>
  mcpCall(server, token, { jsonrpc: "2.0", id: 1, method: "tools/call", params: { name, arguments: args } });

/** A linked app with an uploaded snapshot and one connection, as the inbox's tests start. */
export interface TestStudent {
  link: TestLink;
  access: string;
  refresh: string;
  grant: string;
}

/** The link and its first connection, acknowledged unless `fresh`. */
export async function connectedStudent(server: TestServer, fresh = false): Promise<TestStudent> {
  const link = await linkDevice(server);
  await upload(server, link);
  const tokens = await connect(server, link.code);
  const grant = tokens.access_token.split(".")[0] as string;
  if (!fresh && (await appCall(server, link, "POST", `/v1/link/grant/${grant}/acknowledge`)).status !== 204)
    throw new Error("not acknowledged");
  return { link, access: tokens.access_token, refresh: tokens.refresh_token, grant };
}

/** A further connection of the same link, with a new code. */
export async function secondConnection(server: TestServer, one: TestStudent, acknowledge = true): Promise<TestStudent> {
  const tokens = await connect(server, await newCode(server, one.link));
  const grant = tokens.access_token.split(".")[0] as string;
  if (acknowledge) await appCall(server, one.link, "POST", `/v1/link/grant/${grant}/acknowledge`);
  return { ...one, access: tokens.access_token, refresh: tokens.refresh_token, grant };
}

/** `send_flashcards` as `who`: the answer's text, its value, or its error. */
export async function sendDeck(server: TestServer, who: TestStudent, args: Record<string, unknown>) {
  const result = json(await toolCall(server, who.access, "send_flashcards", args)).result as {
    content: { text: string }[];
    structuredContent?: Record<string, unknown>;
    isError?: boolean;
  };
  const text = result.content[0]?.text ?? "";
  return {
    text,
    value: result.structuredContent,
    error: result.isError ? (JSON.parse(text).error as { code: string; message: string }) : null,
  };
}

/** The decks the app is shown, from `GET /v1/link`. */
export const decksShown = async (server: TestServer, link: TestLink) =>
  json(await appCall(server, link, "GET", "/v1/link")).decks as {
    id: string;
    connection: string;
    sent: number;
    expires: number;
  }[];
