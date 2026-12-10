/**
 * Approving a sign-in in the app (docs/connector.md › Approving in the app), the part the app and the server share: where the
 * link points, how the app finds the request in it, and what the server answers about the request. The link carries a request
 * token, sealed by the server: it names the request and its client, and finishes nothing by itself (only the browser that opened
 * the sign-in can, by its cookie).
 */
import type { ClientKind } from "../store";

/** The path of the link on the connector's host: `https://mcp.studium-autopilot.de/approve/<token>` (the universal link). */
export const APPROVAL_PATH = "/approve/";

/** The app's own scheme (`app.config.ts` › scheme): `studiumautopilot://approve/<token>`, for a link tapped on the connector's page. */
export const APP_SCHEME = "studiumautopilot";

/** A request token: base64url, the length a sealed request has with any known client's host, and no more. */
const TOKEN = /^[A-Za-z0-9_-]{40,600}$/;

/** True for a string that may be a request token; whether it is one only the server can tell. */
export const isApprovalToken = (token: unknown): token is string => typeof token === "string" && TOKEN.test(token);

/**
 * The token in a link from outside: the connector's own `https://` link (`origin` + `APPROVAL_PATH`) or the app's scheme's
 * (`studiumautopilot://approve/<token>`), each with nothing after the token. Null for any other link.
 */
export function approvalTokenOf(link: string, origin: string): string | null {
  const prefixes = [`${origin}${APPROVAL_PATH}`, `${APP_SCHEME}://${APPROVAL_PATH.slice(1)}`, `${APP_SCHEME}:///${APPROVAL_PATH.slice(1)}`];
  const prefix = prefixes.find((one) => link.startsWith(one));
  if (prefix === undefined) return null;
  const token = link.slice(prefix.length).replace(/\/$/, "");
  return isApprovalToken(token) ? token : null;
}

/** The kinds of client a sign-in may be approved for in the app: known clients, on the web or as a program on the computer. */
export type ApprovableKind = Extract<ClientKind, "web" | "local">;

/** `POST /v1/link/approval`: what the request is, as the consent page names it, and whether the link has a place left. */
export interface ApprovalRequest {
  /** The client's host: a web client's own, or a local program's publisher (`ClientInfo.host`). */
  client: string;
  kind: ApprovableKind;
  /** Where a known web client's access goes when that isn't its own host (the page's "Der Zugang geht an"); else null. */
  to: string | null;
  /** When the request runs out (ms): the sign-in's 10 minutes. */
  expiresAt: number;
  /** The link's places for connections, and whether all are taken (tombstones too). */
  maxConnections: number;
  full: boolean;
}

const HOST = /^[a-z0-9.-]{1,253}$/;

/** The answer read strictly; null for anything else. */
export function approvalRequestOf(body: unknown): ApprovalRequest | null {
  if (typeof body !== "object" || body === null) return null;
  const value = body as Record<string, unknown>;
  const { client, kind, to, expires_at, max_connections, full } = value;
  if (typeof client !== "string" || !HOST.test(client) || (kind !== "web" && kind !== "local")) return null;
  if (to !== null && (typeof to !== "string" || !HOST.test(to))) return null;
  if (typeof expires_at !== "number" || !Number.isFinite(expires_at) || typeof full !== "boolean") return null;
  if (typeof max_connections !== "number" || !Number.isInteger(max_connections) || max_connections < 1 || max_connections > 10) return null;
  return { client, kind, to, expiresAt: expires_at, maxConnections: max_connections, full };
}

/**
 * Why the server refused a request or an answer, as `Call`'s `error` names it: `expired` (410, the sign-in's 10 minutes are over),
 * `answered` (409, it was answered already, in this app or another), `full` (409, every place of the link is taken),
 * `invalid_request` (400, no token this server made).
 */
export type ApprovalRefusal = "expired" | "answered" | "full" | "invalid_request";
