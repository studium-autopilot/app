/**
 * WebDAV to the student's own server (AGENTS.md › Promises): only below the address the student entered, `…/studium-autopilot/`,
 * only HTTPS with the system's certificate check, without cookies, without following a redirect. Only these paths go out: the
 * folder itself, `blobs/`, `blobs/<sha256>`, `manifest.json` and the connection check's probe file. A request to anything else
 * is never sent, and an answer from another address counts as none. The password is read from the Keychain right before each
 * request and goes only into its `Authorization` header. The device passes expo/fetch (NSURLSession), which holds a body in
 * memory: files are at most 50 MB (`MIRROR_MAX_BYTES`).
 */
import { base64url } from "@studium-autopilot/connector/client";
import { untilAborted } from "../connector/abortable";

/** The folder on the server that holds everything the app writes. */
export const MIRROR_FOLDER = "studium-autopilot/";

const SMALL_TIMEOUT_MS = 20_000;
/** A slow uplink still finishes a large file: at least 100 kB/s. */
const SLOWEST_BYTES_PER_MS = 100;

export type MirrorMethod = "HEAD" | "GET" | "PUT" | "DELETE" | "MKCOL";

/** What of `fetch` this uses; the global one and expo/fetch both fit. */
export type MirrorFetch = (
  url: string,
  init: {
    method: MirrorMethod;
    headers: Readonly<Record<string, string>>;
    body?: Uint8Array | string;
    credentials: "omit";
    redirect: "error";
    signal: AbortSignal;
  },
) => Promise<{
  status: number;
  url: string;
  headers?: { get(name: string): string | null };
  text(): Promise<string>;
  body?: { cancel(): Promise<void> } | null;
}>;

export interface MirrorRequest {
  method: MirrorMethod;
  /** Below `studium-autopilot/`: "" for the folder, `blobs/`, `blobs/<sha256>`, `manifest.json`, `probe-<id>.txt`. */
  path: string;
  body?: Uint8Array | string;
  contentType?: string;
  /** The push's deadline (the background task's end): the request stops with it. */
  signal?: AbortSignal;
}

export interface MirrorAnswer {
  status: number;
  body: string;
  /** What a HEAD says the file's size is, when it says so. */
  size?: number;
}

/** The server's answer; null when there was none (offline, timeout, a certificate iOS refused, a redirect, another address). */
export type MirrorHttp = (request: MirrorRequest) => Promise<MirrorAnswer | null>;

const ALLOWED_PATH = /^(?:|blobs\/|blobs\/[0-9a-f]{64}|manifest\.json|probe-[0-9a-z]{1,32}\.txt)$/;
const HOST = /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)*|\[[0-9a-f:.]+\])$/;
const PATH_SEGMENT = /^(?:[A-Za-z0-9._~!$&'()*+,;=:@-]|%[0-9A-F]{2})*$/;
const UNRESERVED = /^[A-Za-z0-9._~-]$/;
/** Encoded characters a path must never carry: "/" and "\", which a server may read as a separator, and control characters. */
const FORBIDDEN_ENCODED = /%(?:2F|5C|[01][0-9A-F]|7F)/;

/**
 * One path segment with its percent-encoding in one spelling (RFC 3986 § 6.2.2): unreserved characters decoded, every other
 * escape in upper case. So `%2e%2e` is `..`, which the caller refuses, and one folder has one address.
 */
function canonicalSegment(segment: string): string {
  return segment.replace(/%([0-9A-Fa-f]{2})/g, (escape, hex: string) => {
    const character = String.fromCharCode(parseInt(hex, 16));
    return UNRESERVED.test(character) ? character : escape.toUpperCase();
  });
}

/** The address with its escapes' hex in upper case: what `parseMirrorAddress` gave before it decoded unreserved characters. */
const upperEscapes = (address: string) => address.replace(/%[0-9A-Fa-f]{2}/g, (escape) => escape.toUpperCase());

/**
 * The address as the student typed it, made the folder's URL with a trailing slash: `https://`, a host (no user or password in
 * it), an optional port, a path without `.` or `..` segments (encoded ones too) or an encoded `/`, `\` or control character,
 * no query and no fragment; its escapes in one spelling (`canonicalSegment`). Null for anything else: an `http://` address never
 * gets the password.
 */
export function parseMirrorAddress(text: string): string | null {
  const match = /^https:\/\/([^/?#]+)(\/[^?#]*)?$/i.exec(text.trim());
  if (!match) return null;
  const authority = (match[1] ?? "").toLowerCase();
  const port = /^(.*?)(?::(\d{1,5}))?$/.exec(authority);
  const host = port?.[1] ?? "";
  const portNumber = port?.[2] === undefined ? null : Number(port[2]);
  if (!HOST.test(host) || (portNumber !== null && (portNumber < 1 || portNumber > 65_535))) return null;
  const segments = (match[2] ?? "/")
    .split("/")
    .filter((segment) => segment !== "")
    .map(canonicalSegment);
  if (
    segments.some(
      (segment) =>
        segment === "." || segment === ".." || !PATH_SEGMENT.test(segment) || FORBIDDEN_ENCODED.test(segment),
    )
  ) {
    return null;
  }
  const path = segments.length ? `/${segments.join("/")}/` : "/";
  return `https://${host}${portNumber === null || portNumber === 443 ? "" : `:${portNumber}`}${path}`;
}

/**
 * `Basic <base64 of user:password>`, UTF-8 as RFC 7617 asks. Null for a user name with a colon or a control character, which
 * RFC 7617 forbids: a server splits at the first colon, so user `a:b` with password `pw` would sign in as `a` with `b:pw`.
 */
export function basicAuthorization(user: string, password: string): string | null {
  // eslint-disable-next-line no-control-regex -- control characters are what this refuses
  if (/[:\x00-\x1f\x7f]/.test(user)) return null;
  const url = base64url(new TextEncoder().encode(`${user}:${password}`));
  const standard = url.replace(/-/g, "+").replace(/_/g, "/");
  return `Basic ${standard}${"=".repeat((4 - (standard.length % 4)) % 4)}`;
}

/** The size in a HEAD's answer; none when what it would send is compressed. */
function sizeOf({ headers }: Awaited<ReturnType<MirrorFetch>>): { size?: number } {
  const length = headers?.get("content-length");
  return length && /^\d+$/.test(length) && !headers?.get("content-encoding") ? { size: Number(length) } : {};
}

/**
 * HTTP to `address` (as `parseMirrorAddress` gave it). `authorization` reads the Keychain at each request; null (the password
 * is gone) sends nothing.
 */
export function mirrorHttp(
  address: string,
  authorization: () => Promise<string | null>,
  send: MirrorFetch,
): MirrorHttp {
  // An address stored before escapes were spelt one way still counts when only the case of their hex differs.
  const canonical = parseMirrorAddress(address);
  const root = canonical !== null && canonical === upperEscapes(address) ? `${canonical}${MIRROR_FOLDER}` : null;
  return async ({ method, path, body, contentType, signal }) => {
    if (root === null || !ALLOWED_PATH.test(path)) return null;
    const url = `${root}${path}`;
    const header = await authorization();
    if (header === null) return null;
    const controller = new AbortController();
    const size = typeof body === "string" ? body.length : (body?.length ?? 0);
    const timer = setTimeout(() => controller.abort(), Math.max(SMALL_TIMEOUT_MS, size / SLOWEST_BYTES_PER_MS));
    const stop = () => controller.abort();
    signal?.addEventListener("abort", stop);
    try {
      if (signal?.aborted) return null;
      const response = await send(url, {
        method,
        headers: { authorization: header, ...(contentType ? { "content-type": contentType } : {}) },
        ...(body !== undefined ? { body } : {}),
        credentials: "omit",
        redirect: "error",
        signal: controller.signal,
      });
      if (response.url && response.url !== url) {
        void response.body?.cancel().catch(() => undefined);
        return null;
      }
      if (method !== "GET") {
        // Nobody reads this body: cancelled, it doesn't keep the connection or the memory it would fill.
        void response.body?.cancel().catch(() => undefined);
        return { status: response.status, body: "", ...(method === "HEAD" ? sizeOf(response) : {}) };
      }
      return { status: response.status, body: await untilAborted(response.text(), controller.signal) };
    } catch {
      return null;
    } finally {
      clearTimeout(timer);
      signal?.removeEventListener("abort", stop);
    }
  };
}
