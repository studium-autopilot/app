/**
 * Checks of what the renderer sends over IPC, before any of it is used: a uni request has exactly the transport request's fields
 * with sane types and limits, a download a destination under `tmp/`. Values the main process doesn't expect end the call with a
 * TypeError; nothing is sent then. The relay's arguments are checked here for their shape only; the relay backend judges the rest.
 */
import { LIMITS } from "@studium-autopilot/uni";
import type { WireDownload, WireRequest } from "../../../mobile/src/native/desktopBridge";
import { LABEL_BYTES } from "@studium-autopilot/relay";
import { MAX_RELAY_REQUEST_MS } from "../../../mobile/src/native/relayHttp";
import { RELAY_CONSENT_VERSION } from "../../../mobile/src/services/relay/keeper";

const fail = (what: string): never => {
  throw new TypeError(`bad ${what}`);
};

const object = (value: unknown, what: string): Record<string, unknown> =>
  value !== null && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : fail(what);

/** A request's form body: the university's forms are a few KB; nothing near this is one. */
export const MAX_BODY_CHARS = 4 * 1024 * 1024;
/**
 * Bytes in one call: a chunk of a picked file (4 MB), an attachment written whole (30 MB at most) or a mail with its attachments
 * in base64 (25 MB before encoding). One message never holds more than this in the main process's memory.
 */
export const MAX_BYTES = 64 * 1024 * 1024;

const positive = (value: unknown, max: number, what: string): number =>
  typeof value === "number" && Number.isFinite(value) && value > 0 ? Math.min(value, max) : fail(what);

export function checkRequest(value: unknown): WireRequest {
  const request = object(value, "request");
  const { url, method, body, redirect, timeoutMs, answerTimeoutMs, maxBytes, anonymous } = request;
  if (typeof url !== "string" || url.length > 16 * 1024) fail("url");
  if (method !== "GET" && method !== "POST") fail("method");
  if (body !== null && (typeof body !== "string" || method !== "POST" || body.length > MAX_BODY_CHARS)) fail("body");
  if (redirect !== "follow" && redirect !== "manual") fail("redirect");
  return {
    url: url as string,
    method: method as WireRequest["method"],
    // The main process's sessions set their own headers; the renderer's are not sent.
    headers: {},
    body: body as string | null,
    redirect: redirect as WireRequest["redirect"],
    timeoutMs: positive(timeoutMs, LIMITS.fileTimeoutMs, "timeout"),
    ...(answerTimeoutMs === undefined ? {} : { answerTimeoutMs: positive(answerTimeoutMs, LIMITS.fileTimeoutMs, "answer timeout") }),
    maxBytes: positive(maxBytes, 2 * 1024 * 1024 * 1024, "size limit"),
    ...(anonymous === true ? { anonymous: true } : {}),
  };
}

export function checkDownload(value: unknown): WireDownload {
  const destination = object(value, "download").destination;
  if (typeof destination !== "string" || !destination.startsWith("tmp/")) fail("destination");
  return { ...checkRequest(value), destination: destination as string };
}

export function checkId(value: unknown): number {
  return typeof value === "number" && Number.isSafeInteger(value) && value > 0 ? value : fail("id");
}

export function checkString(value: unknown, what: string, max = 1024 * 1024): string {
  return typeof value === "string" && value.length <= max ? value : fail(what);
}

export function checkStrings(value: unknown, what: string): string[] {
  return Array.isArray(value) && value.length <= 10_000 && value.every((item) => typeof item === "string") ? (value as string[]) : fail(what);
}

export function checkBytes(value: unknown): Uint8Array {
  return value instanceof Uint8Array && value.byteLength <= MAX_BYTES ? value : fail("bytes");
}

/** The relay's listing number the renderer holds, or null for a full listing. */
export function checkSince(value: unknown): number | null {
  return value === null || (typeof value === "number" && Number.isSafeInteger(value) && value >= 0) ? value : fail("since");
}

/** A sync file as a listing gave it: a device id, a file name and a version, each short (`isRelayId`, `isFileName` judge them). */
export function checkSyncFile(value: unknown): { device: string; name: string; version: string | null } {
  const { device, name, version } = object(value, "file");
  if (version !== null && (typeof version !== "string" || version.length > 64)) fail("version");
  return { device: checkString(device, "device", 64), name: checkString(name, "name", 64), version: version as string | null };
}

export function checkBoolean(value: unknown, what: string): boolean {
  return typeof value === "boolean" ? value : fail(what);
}

/** A device's label for the relay's device list ("Windows-PC"): short text, which the keeper seals. */
export function checkLabel(value: unknown): string {
  return checkString(value, "label", LABEL_BYTES);
}

/** The consent the student agreed to before a join: only the version the app shows (`RELAY_CONSENT_VERSION`). */
export function checkConsent(value: unknown): number {
  return value === RELAY_CONSENT_VERSION ? value : fail("consent");
}

/** A read's wait, at most the relay's longest request. */
export function checkWait(value: unknown): number {
  return positive(value, MAX_RELAY_REQUEST_MS, "wait");
}
