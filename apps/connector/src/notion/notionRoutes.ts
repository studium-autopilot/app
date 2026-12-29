/**
 * Signing in to Notion for the app (`packages/notion/src/broker.ts` says why it goes through here): on to Notion's page, back
 * with its code sealed for the app that asked, and the three requests that need the client secret. It stores nothing and logs
 * only the endpoint and a status: a token, a code or a workspace's name is never in a line. The student's pages never pass
 * through here; the app talks to Notion itself.
 */
import {
  CALLBACK_PATH,
  CONNECT_PATH,
  isSecret,
  isTicket,
  isToken,
  NOTION_VERSION,
  READY_PATH,
  REFRESH_PATH,
  RETURN_LINK,
  REVOKE_PATH,
  TOKEN_PATH,
  type NotionAccess,
} from "@studium-autopilot/notion";
import type { HttpResponse } from "@studium-autopilot/connector";
import { readCapped } from "../outbound";
import { esc, html, respond } from "../pageFrame";
import { openTicket, sealTicket } from "./ticket";

export interface NotionEnv {
  /** The Notion connection's OAuth client id and secret, Worker secrets both; without them nobody can connect (503). */
  NOTION_CLIENT_ID?: string;
  NOTION_CLIENT_SECRET?: string;
}

export interface NotionDeps {
  fetch(url: string, init: RequestInit): Promise<Response>;
  now(): number;
  pepper: Uint8Array | null;
  log(line: Record<string, unknown>): void;
}

const API = "https://api.notion.com/v1/oauth/";
const MAX_BODY = 8 * 1024;
const MAX_ANSWER = 64 * 1024;
const TIMEOUT_MS = 10_000;
/** Notion's codes are short; anything longer isn't one. */
const CODE = /^[\x21-\x7e]{1,1024}$/;

const PATHS = new Set([CONNECT_PATH, CALLBACK_PATH, READY_PATH, TOKEN_PATH, REFRESH_PATH, REVOKE_PATH]);
export const isNotionPath = (path: string): boolean => PATHS.has(path);

const json = (status: number, body: unknown) =>
  Response.json(body, { status, headers: { "cache-control": "no-store", "x-content-type-options": "nosniff" } });
const page = ({ status, headers, body }: HttpResponse) => new Response(body, { status, headers });

const stopped = (status: number, text: string) =>
  page(
    respond(
      status,
      html("Notion – Studium Autopilot", `<h1>Verbinden nicht möglich</h1><p class="error">${esc(text)}</p>`),
    ),
  );

/** Opens the app by itself and by a button: some browsers open another app only on a tap. */
function backToApp(heading: string, text: string, query: string): Response {
  const link = `${RETURN_LINK}?${query}`;
  const body =
    `<h1>Notion</h1><p class="host">${esc(heading)}</p><p>${esc(text)}</p>` +
    `<a class="button" href="${esc(link)}">Zurück zur App</a>`;
  return page(
    respond(200, html("Notion – Studium Autopilot", body, `<meta http-equiv="refresh" content="0;url=${esc(link)}">`)),
  );
}

interface Client {
  id: string;
  secret: string;
}
const clientOf = (env: NotionEnv): Client | null =>
  isToken(env.NOTION_CLIENT_ID) && isToken(env.NOTION_CLIENT_SECRET)
    ? { id: env.NOTION_CLIENT_ID, secret: env.NOTION_CLIENT_SECRET }
    : null;

/** Notion's answer to a request with the client secret; null when there was none. */
async function askNotion(
  deps: NotionDeps,
  client: Client,
  endpoint: "token" | "revoke",
  body: Record<string, string>,
): Promise<{ status: number; body: unknown } | null> {
  try {
    const response = await deps.fetch(`${API}${endpoint}`, {
      method: "POST",
      redirect: "manual",
      headers: {
        authorization: `Basic ${btoa(`${client.id}:${client.secret}`)}`,
        "content-type": "application/json",
        "notion-version": NOTION_VERSION,
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    const bytes = await readCapped(response, MAX_ANSWER);
    if (bytes === null) return null;
    let parsed: unknown = null;
    try {
      parsed = JSON.parse(new TextDecoder().decode(bytes));
    } catch {
      // An answer that isn't JSON says only its status.
    }
    return { status: response.status, body: parsed };
  } catch {
    return null;
  }
}

/** Notion's token answer as the app takes it, or the app's reason why there is none. */
function accessAnswer(answer: { status: number; body: unknown } | null): Response {
  if (answer === null || answer.status === 429 || answer.status >= 500)
    return json(502, { error: "notion_unreachable" });
  const body = (answer.body ?? {}) as Record<string, unknown>;
  // A yes without an access is Notion's trouble, not the end of the student's: the app asks again later.
  if (answer.status === 200 && !isToken(body.access_token)) return json(502, { error: "notion_unreachable" });
  if (answer.status !== 200 || !isToken(body.access_token)) {
    // The app's own mistake (a wrong secret here) must not read as the student's access having ended.
    return body.code === "invalid_client" || answer.status === 401
      ? json(503, { error: "notion_off" })
      : json(401, { error: "refused" });
  }
  const access: NotionAccess = {
    accessToken: body.access_token,
    refreshToken: isToken(body.refresh_token) ? body.refresh_token : null,
    workspace: typeof body.workspace_name === "string" ? body.workspace_name : null,
    workspaceId: typeof body.workspace_id === "string" ? body.workspace_id : null,
  };
  return json(200, access);
}

async function bodyOf(request: Request): Promise<Record<string, unknown> | null> {
  const bytes = await readCapped(request, MAX_BODY);
  if (bytes === null) return null;
  try {
    const body: unknown = JSON.parse(new TextDecoder().decode(bytes));
    return typeof body === "object" && body !== null ? (body as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

/** The answer to a request on one of the paths above. */
export async function notionRoute(request: Request, env: NotionEnv, deps: NotionDeps): Promise<Response> {
  const url = new URL(request.url);
  const answer = await route(request, url, env, deps);
  deps.log({ notion: url.pathname, status: answer.status });
  return answer;
}

async function route(request: Request, url: URL, env: NotionEnv, deps: NotionDeps): Promise<Response> {
  const path = url.pathname;
  const client = clientOf(env);
  const { pepper } = deps;
  const shown = path === CONNECT_PATH || path === CALLBACK_PATH;
  if (request.method !== (shown || path === READY_PATH ? "GET" : "POST"))
    return json(405, { error: "method_not_allowed" });
  if (client === null || pepper === null)
    return shown
      ? stopped(503, "Notion ist gerade nicht verfügbar. Versuch es später in der App noch einmal.")
      : json(503, { error: "notion_off" });
  const redirect = `${url.origin}${CALLBACK_PATH}`;

  if (path === READY_PATH) return new Response(null, { status: 204, headers: { "cache-control": "no-store" } });
  if (path === CONNECT_PATH) {
    const challenge = url.searchParams.get("c");
    if (!isSecret(challenge)) return stopped(400, "Tippe in der App noch einmal auf „Zustimmen und verbinden“.");
    const query = new URLSearchParams({
      client_id: client.id,
      redirect_uri: redirect,
      response_type: "code",
      owner: "user",
      state: challenge,
    });
    return new Response(null, {
      status: 302,
      headers: { location: `${API}authorize?${query}`, "cache-control": "no-store", "referrer-policy": "no-referrer" },
    });
  }
  if (path === CALLBACK_PATH) {
    const challenge = url.searchParams.get("state");
    const code = url.searchParams.get("code");
    if (url.searchParams.has("error"))
      return backToApp(
        "Nicht verbunden",
        "Du hast Notion den Zugriff nicht erlaubt.",
        isSecret(challenge) ? `denied=1&c=${challenge}` : "denied=1",
      );
    if (!isSecret(challenge) || code === null || !CODE.test(code))
      return stopped(400, "Tippe in der App noch einmal auf „Zustimmen und verbinden“.");
    const ticket = await sealTicket(pepper, code, challenge, deps.now());
    return backToApp("Fast fertig", "Die App richtet deine Seite in Notion ein.", `ticket=${ticket}&c=${challenge}`);
  }

  const body = await bodyOf(request);
  if (path === TOKEN_PATH) {
    if (!isTicket(body?.ticket) || !isSecret(body.verifier)) return json(400, { error: "invalid" });
    const code = await openTicket(pepper, body.ticket, body.verifier, deps.now());
    if (code === null) return json(401, { error: "refused" });
    return accessAnswer(
      await askNotion(deps, client, "token", { grant_type: "authorization_code", code, redirect_uri: redirect }),
    );
  }
  if (path === REFRESH_PATH) {
    if (!isToken(body?.refreshToken)) return json(400, { error: "invalid" });
    return accessAnswer(
      await askNotion(deps, client, "token", { grant_type: "refresh_token", refresh_token: body.refreshToken }),
    );
  }
  if (!isToken(body?.accessToken)) return json(400, { error: "invalid" });
  const revoked = await askNotion(deps, client, "revoke", { token: body.accessToken });
  return revoked?.status === 200 ? new Response(null, { status: 204 }) : json(502, { error: "notion_unreachable" });
}
