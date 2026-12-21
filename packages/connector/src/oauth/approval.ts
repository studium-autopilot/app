/**
 * A sign-in the student approves in the app instead of typing a code (docs/connector.md › Approving in the app). `GET /authorize`
 * makes a random request id and seals it twice under the pepper: into the sign-in (the page's form, bound to the browser by its
 * cookie) and, with the client as the page names it, into the request token the page links to (`/approve/<token>`). The token is
 * all the app gets: it names the request and finishes nothing, since only the browser that holds the sign-in and its cookie can
 * (`approvalWait.ts`). The app's answer is stored under HMAC(pepper, id), K wrapped under the pepper and the id, so neither a
 * copy of D1 nor the pepper alone opens it, and a 128-bit id, unlike a 50-bit code, can't be searched for.
 */
import { APPROVAL_PATH, APP_SCHEME, isApprovalToken, type ApprovableKind } from "../client/approval";
import { base64url, concatBytes } from "../bytes";
import type { Platform } from "../crypto";
import { openText, sealText } from "../keys";
import type { ClientInfo } from "../store";

/** The Android app's package: an `intent:` link names it, so no other app that claims the scheme gets the request. */
export const ANDROID_PACKAGE = "io.github.pdotwalt.studiumautopilot";

/** What the request token holds: the request id, the client as the page names it and when it runs out (the sign-in's end). */
export interface ApprovalToken {
  id: string;
  client: string;
  kind: ApprovableKind;
  /** A known web client's redirect host when that isn't its own host (the page's "Der Zugang geht an"); else null. */
  to: string | null;
  expiresAt: number;
}

/** Only a known client may be approved in the app: its metadata document vouches for it. A registered one keeps the code. */
export const approvable = (client: ClientInfo): client is ClientInfo & { kind: ApprovableKind } =>
  client.kind === "web" || client.kind === "local";

export async function sealApprovalToken(
  platform: Platform,
  pepper: Uint8Array,
  issuer: string,
  token: ApprovalToken,
): Promise<string> {
  const short = {
    r: token.id,
    h: token.client,
    k: token.kind === "web" ? "w" : "l",
    ...(token.to ? { t: token.to } : {}),
    e: token.expiresAt,
  };
  return sealText(platform, pepper, "approval", issuer, JSON.stringify(short));
}

/** The token's request, or null when this server didn't seal it (another issuer, changed bytes) or it isn't one. Expiry is the caller's. */
export async function openApprovalToken(
  platform: Platform,
  pepper: Uint8Array,
  issuer: string,
  token: unknown,
): Promise<ApprovalToken | null> {
  if (!isApprovalToken(token)) return null;
  const text = await openText(platform, pepper, "approval", issuer, token);
  if (text === null) return null;
  const short = JSON.parse(text) as { r: string; h: string; k: "w" | "l"; t?: string; e: number };
  return {
    id: short.r,
    client: short.h,
    kind: short.k === "w" ? "web" : "local",
    to: short.t ?? null,
    expiresAt: short.e,
  };
}

/** The store's key for the answer to request `id`. */
export async function approvalLookup(platform: Platform, pepper: Uint8Array, id: string): Promise<string> {
  return base64url(await platform.crypto.hmacSha256(pepper, platform.utf8Encode(`approval:${id}`)));
}

/** What K waits under once the app said yes: pepper and request id together. */
export const approvalSecret = (platform: Platform, pepper: Uint8Array, id: string): Uint8Array =>
  concatBytes(pepper, platform.utf8Encode(`approval:${id}`));

/** The link a phone's camera opens in the app (iOS's universal link, Android's App Link): the QR code's. */
export const approvalLink = (issuer: string, token: string): string => `${issuer}${APPROVAL_PATH}${token}`;

/**
 * The link the page's button opens the app with on this device. A browser keeps a link to its own page's host in the browser,
 * so the universal link would never leave the page; the app's scheme opens it, on Android through an `intent:` link that names
 * the package.
 */
export function appOpenLink(token: string, userAgent: string | null): string {
  const path = `${APPROVAL_PATH.slice(1)}${token}`;
  return /\bAndroid\b/i.test(userAgent ?? "")
    ? `intent://${path}#Intent;scheme=${APP_SCHEME};package=${ANDROID_PACKAGE};end`
    : `${APP_SCHEME}://${path}`;
}
