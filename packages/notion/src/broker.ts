/**
 * What the app and our server agree on for signing in to Notion (`apps/connector/src/notion/`). Notion gives access only for a
 * client secret, which no app can keep, so the server adds it and hands the access on; it stores nothing. The app proves that it
 * started the sign-in: it sends the hash of a secret of its own at the start and that secret at the end (as PKCE does), so
 * another app that catches the way back can do nothing with it.
 */

/** `GET ?c=<challenge>`: on to Notion's page. */
export const CONNECT_PATH = "/notion/connect";
/** Where Notion sends the browser back to; registered with Notion as the only redirect. */
export const CALLBACK_PATH = "/notion/callback";
/** `GET`: 204 when the server can sign in to Notion, 503 while it can't. */
export const READY_PATH = "/v1/notion";
/** `POST {ticket, verifier}` → `NotionAccess`. */
export const TOKEN_PATH = "/v1/notion/token";
/** `POST {refreshToken}` → `NotionAccess`; 401 when Notion no longer takes it. */
export const REFRESH_PATH = "/v1/notion/refresh";
/** `POST {accessToken}`: Notion forgets the access. */
export const REVOKE_PATH = "/v1/notion/revoke";

/** The app's own link the server's page opens: `studiumautopilot://notion?…`. */
export const RETURN_LINK = "studiumautopilot://notion";

/** A sign-in that isn't finished by then starts again. */
export const SIGN_IN_MS = 15 * 60_000;

/** 32 bytes as base64url: a verifier, and the SHA-256 of one. */
export const isSecret = (text: unknown): text is string => typeof text === "string" && /^[A-Za-z0-9_-]{43}$/.test(text);
export const isTicket = (text: unknown): text is string =>
  typeof text === "string" && /^[A-Za-z0-9_-]{40,2000}$/.test(text);

export interface NotionAccess {
  accessToken: string;
  refreshToken: string | null;
  /** The workspace's name, for the settings; null where Notion names none. */
  workspace: string | null;
  /** The workspace itself: two may have one name. */
  workspaceId: string | null;
}

/** Header-safe and short enough: anything else is no token. */
export const isToken = (text: unknown): text is string =>
  typeof text === "string" && /^[\x21-\x7e]{1,4096}$/.test(text);

/** The server's answer read strictly, null when it isn't one. */
export function readAccess(body: unknown): NotionAccess | null {
  if (typeof body !== "object" || body === null) return null;
  const { accessToken, refreshToken, workspace, workspaceId } = body as Record<string, unknown>;
  if (!isToken(accessToken)) return null;
  return {
    accessToken,
    refreshToken: isToken(refreshToken) ? refreshToken : null,
    workspace: typeof workspace === "string" && workspace !== "" ? workspace.slice(0, 200) : null,
    workspaceId: typeof workspaceId === "string" && /^[A-Za-z0-9-]{1,64}$/.test(workspaceId) ? workspaceId : null,
  };
}

/** `challenge` names the sign-in it answers; null where Notion's no doesn't say. */
export type NotionReturn =
  | { kind: "ticket"; ticket: string; challenge: string }
  | { kind: "denied"; challenge: string | null };

/** The link the server's page opened the app with, or null for any other. */
export function readReturn(link: string): NotionReturn | null {
  const match = /^(?:studiumautopilot:\/{2,3}|\/)notion\/?\?([A-Za-z0-9_\-=&]+)$/.exec(link);
  if (!match) return null;
  const params = new Map((match[1] ?? "").split("&").map((pair) => pair.split("=", 2) as [string, string | undefined]));
  const challenge = params.get("c");
  if (params.get("denied") === "1") return { kind: "denied", challenge: isSecret(challenge) ? challenge : null };
  const ticket = params.get("ticket");
  return isTicket(ticket) && isSecret(challenge) ? { kind: "ticket", ticket, challenge } : null;
}
