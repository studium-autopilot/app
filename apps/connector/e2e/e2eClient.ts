/**
 * What the end-to-end steps share (`local.e2e.ts`, `plan.e2e.ts`): where the Worker runs and which step this run is, the state
 * file `pair` writes for the later steps, an AI client as the official SDK sees one, the student's browser on the consent page,
 * and the app's and a further client's calls on the link `pair` made.
 */
import { readFileSync } from "node:fs";
import { auth, type OAuthClientProvider } from "@modelcontextprotocol/sdk/client/auth.js";
import type {
  OAuthClientInformationMixed,
  OAuthClientMetadata,
  OAuthTokens,
} from "@modelcontextprotocol/sdk/shared/auth.js";
import { expect } from "vitest";
import { webPlatform, type WebGlobals } from "@studium-autopilot/connector";

export const BASE = (process.env.E2E_BASE ?? "http://127.0.0.1:8787").replace(/\/+$/, "");
export const STATE = process.env.E2E_STATE ?? "";
export const STEP = process.env.E2E_STEP ?? "";
export const platform = webPlatform(globalThis as unknown as WebGlobals);

/** An AI client as the SDK sees one: DCR, PKCE, tokens in memory; the browser step is ours. */
export class Provider implements OAuthClientProvider {
  info: OAuthClientInformationMixed | undefined;
  saved: OAuthTokens | undefined;
  verifier = "";
  authorizationUrl: URL | null = null;
  readonly redirectUrl = "http://127.0.0.1:53682/callback";
  get clientMetadata(): OAuthClientMetadata {
    return {
      client_name: "phase-2 e2e",
      redirect_uris: [this.redirectUrl],
      grant_types: ["authorization_code", "refresh_token"],
      response_types: ["code"],
      token_endpoint_auth_method: "none",
    };
  }
  clientInformation = () => this.info;
  saveClientInformation = (info: OAuthClientInformationMixed) => void (this.info = info);
  tokens = () => this.saved;
  saveTokens = (tokens: OAuthTokens) => void (this.saved = tokens);
  redirectToAuthorization = (url: URL) => void (this.authorizationUrl = url);
  saveCodeVerifier = (verifier: string) => void (this.verifier = verifier);
  codeVerifier = () => this.verifier;
}

export type State = { access: string; credential: string; grant: string; key: string; connector: string };
export const readState = () => JSON.parse(readFileSync(STATE, "utf8")) as State;

/** The student in the browser: open the sign-in page, type the code, follow nothing but read where it would go. */
export async function signIn(url: URL, code: string): Promise<URL> {
  const page = await fetch(url, { redirect: "manual" });
  const html = await page.text();
  expect(html).toContain('<p class="host">unbekanntes Programm auf deinem Rechner</p>');
  const session = /name="session" value="([^"]+)"/.exec(html)?.[1] ?? "";
  const cookie = (page.headers.get("set-cookie") ?? "").split(";")[0] ?? "";
  const answer = await fetch(`${BASE}/authorize`, {
    method: "POST",
    redirect: "manual",
    headers: { "content-type": "application/x-www-form-urlencoded", cookie },
    body: new URLSearchParams({ session, code }).toString(),
  });
  expect(answer.status).toBe(302);
  return new URL(answer.headers.get("location") ?? "");
}

/**
 * The app's calls on the link: its credential, JSON when there is a body, and what it announces, on every call as the app does:
 * one without the headers takes the announcement back.
 */
export const appCaller =
  (state: State, headers: Record<string, string> = {}) =>
  (method: string, path: string, body?: unknown) =>
    fetch(`${BASE}${path}`, {
      method,
      headers: {
        authorization: `Bearer ${state.credential}`,
        ...(body === undefined ? {} : { "content-type": "application/json" }),
        ...headers,
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });

/**
 * A further client connected to the link with a new pairing code (waiting out the 30 s between codes if the last step just made
 * one), new until the app acknowledges it; `pair`'s stays for `revoke`. Its grant and its MCP calls as plain JSON-RPC.
 */
export async function newConnection(state: State) {
  const app = appCaller(state);
  let issued = await app("POST", "/v1/link/code", { key: state.key });
  if (issued.status === 429) {
    await new Promise((done) => setTimeout(done, Number(issued.headers.get("retry-after") ?? "30") * 1000));
    issued = await app("POST", "/v1/link/code", { key: state.key });
  }
  expect(issued.status).toBe(200);
  const provider = new Provider();
  expect(await auth(provider, { serverUrl: state.connector })).toBe("REDIRECT");
  const back = await signIn(provider.authorizationUrl as URL, ((await issued.json()) as { code: string }).code);
  expect(
    await auth(provider, { serverUrl: state.connector, authorizationCode: back.searchParams.get("code") ?? "" }),
  ).toBe("AUTHORIZED");
  const mcp = async (method: string, params: Record<string, unknown>) => {
    const answer = await fetch(`${BASE}/mcp`, {
      method: "POST",
      headers: {
        authorization: `Bearer ${provider.saved?.access_token}`,
        "content-type": "application/json",
        "mcp-protocol-version": "2025-06-18",
      },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
    });
    return ((await answer.json()) as { result: Record<string, unknown> }).result;
  };
  const tools = async () => ((await mcp("tools/list", {})).tools as { name: string }[]).map((tool) => tool.name);
  return { grant: provider.saved?.access_token.split(".")[0] ?? "", mcp, tools };
}
