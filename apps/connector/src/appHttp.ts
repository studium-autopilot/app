/** Web Fetch ↔ connector HttpRequest/HttpResponse adapters and size-cap guards. */
/**
 * The Worker around the connector package: `Request` to `HttpRequest` (bodies read up to a cap, the snapshot upload as bytes),
 * D1, WebCrypto, the pages, the outbound fetches, the log, the alert mail and the crons. It decides nothing about the connector:
 * every rule is in `packages/connector`. What it decides is the transport: only HTTPS to the default port is served, with HSTS
 * (`https.ts`). Without a 32-byte `PEPPER` secret it serves nothing (503): pairing codes would be guessable offline.
 */
import {
  MAX_CARD_PACK_BYTES,
  MAX_REQUEST_BYTES,
  MAX_SEALED_FILE_BYTES,
  MAX_SNAPSHOT_BYTES,
  MAX_TEXT_PACK_BYTES,
  type Alert,
  type HttpRequest,
  type HttpResponse,
} from "@studium-autopilot/connector";

import { SYNC_PREFIX } from "@studium-autopilot/relay/server";

import type { Finding } from "./healthRules";

import { readCapped } from "./outbound";

/** The connector's bindings, and the sync relay's (`relayMount.ts`), whose switch `SYNC_RELAY` is off unless set to `on`. */

/** The paths that ask a gate for its verdict, a join too: its attestation lifts an `open` space. */
export const GATE_PATHS = new Set([
  "/v1/link/challenge",
  "/v1/link",
  `${SYNC_PREFIX}challenge`,
  `${SYNC_PREFIX}space`,
  `${SYNC_PREFIX}join/claim`,
]);

/** An answer written in parts (one that carries a file, `rpcFileResult`): each part as it is, never joined into one string. */
export function partsBody(parts: readonly (string | Uint8Array)[]): ReadableStream<Uint8Array> {
  const encoder = new TextEncoder();
  let at = 0;
  return new ReadableStream<Uint8Array>({
    pull(controller) {
      const part = parts[at++];
      if (part === undefined) controller.close();
      else controller.enqueue(typeof part === "string" ? encoder.encode(part) : part);
    },
  });
}

export const toResponse = (answer: HttpResponse) =>
  new Response(answer.parts ? partsBody(answer.parts) : answer.body === "" ? null : answer.body, {
    status: answer.status,
    headers: answer.headers,
  });

/** The uploads whose body is handed on unread: the text pack, the card pack and a file a device sends, each with its cap. */
export function passedCap(method: string, path: string): number | null {
  if (method !== "PUT") return null;
  if (path === "/v1/text") return MAX_TEXT_PACK_BYTES;
  if (path === "/v1/cards") return MAX_CARD_PACK_BYTES;
  return /^\/v1\/files\/[A-Za-z0-9_-]{22}$/.test(path) ? MAX_SEALED_FILE_BYTES : null;
}

/**
 * A pack's or a file's body, never read here: handed on as the stream it is when it declares a length within the cap (the
 * store writes it to R2 as it arrives), else left unread and refused by the connector by its declared length.
 */
export function passedRequest(request: Request, max: number): HttpRequest {
  const declared = request.headers.get("content-length");
  const length = declared !== null && /^\d{1,12}$/.test(declared.trim()) ? Number(declared) : null;
  const address = request.headers.get("cf-connecting-ip");
  return {
    method: request.method,
    url: request.url,
    header: (name) => request.headers.get(name),
    body: "",
    ...(length !== null && length <= max && request.body !== null ? { passed: { length, stream: request.body } } : {}),
    ...(address ? { address } : {}),
  };
}

export async function toHttpRequest(request: Request): Promise<HttpRequest | Response> {
  const path = new URL(request.url).pathname;
  const passed = passedCap(request.method, path);
  if (passed !== null) return passedRequest(request, passed);
  const upload = request.method === "PUT" && path === "/v1/snapshot";
  const max = upload ? MAX_SNAPSHOT_BYTES : MAX_REQUEST_BYTES;
  const body =
    request.method === "GET" || request.method === "HEAD" ? new Uint8Array() : await readCapped(request, max);
  if (body === null) return Response.json({ error: "too_large" }, { status: 413 });
  const address = request.headers.get("cf-connecting-ip");
  return {
    method: request.method,
    url: request.url,
    header: (name) => request.headers.get(name),
    body: upload ? "" : new TextDecoder().decode(body),
    ...(upload ? { bytes: body } : {}),
    ...(address ? { address } : {}),
  };
}

/** A connector's alert as the mail names it: its kind and numbers. */
export const findingOf = ({ alert, ...facts }: Alert): Finding => ({ name: alert, ...facts });

/**
 * How long the cron's health check waits for the relay's findings (after the relay's janitor): its D1 and Cloudflare's analytics
 * (10 s of its own, `ANALYTICS_TIMEOUT_MS`), well inside a cron's 15 minutes. Past it the check mails without them.
 */
