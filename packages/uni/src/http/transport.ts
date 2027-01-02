/**
 * The transport contract. `createFetchTransport` (`fetchTransport.ts`) implements it over expo/fetch on the device and Node's
 * fetch for the live canary; the demo and tests have their own. The session (`session.ts`) adds the allowlist, the throttle and
 * the User-Agent.
 *
 * Contract, for every implementation:
 * - Cookies belong to the transport: it stores every Set-Cookie (also on redirect responses) and sends matching cookies. The
 *   request never carries a Cookie header, and responses needn't expose Set-Cookie. An `anonymous` request sends no cookie
 *   and keeps none, also not a domain cookie another service left for the same domain.
 * - `redirect: "follow"` follows 301/302/303 as GET without body and 307/308 with method and body; `url` of the response is the
 *   final URL. `redirect: "manual"` returns the 3xx response itself with its `location` header and `url` = the request URL; a
 *   transport that can't do that must throw, never follow (the password POST relies on it).
 * - Failures throw. Throw `UniError` ("timeout", "too-large", "aborted") where the kind is known; anything else counts as a
 *   network error. A "timeout" carries the status of the last answer the server gave (a redirect, or a head whose body came
 *   too slowly), none when nothing came back: only that one can mean the network refuses the host (`timeoutProbe.ts`). Never
 *   put a URL with its query, a body or a header value into an error message.
 * - `maxBytes` is enforced while reading, not after: a body larger than that ends the request with `too-large`.
 */

/** The part of `AbortSignal` this package uses (the DOM type isn't in the ES2022 lib; React Native and Node both provide it). */
export interface AbortSignalLike {
  readonly aborted: boolean;
  addEventListener(type: "abort", listener: () => void): void;
  removeEventListener(type: "abort", listener: () => void): void;
}

/** Fires with whichever of the two fires first. `AbortSignal.any` is missing in React Native. */
export function either(a: AbortSignalLike | null, b: AbortSignalLike | null): AbortSignalLike | null {
  if (!a || !b) return a ?? b;
  return {
    get aborted() {
      return a.aborted || b.aborted;
    },
    addEventListener: (type, listener) => [a, b].forEach((signal) => signal.addEventListener(type, listener)),
    removeEventListener: (type, listener) => [a, b].forEach((signal) => signal.removeEventListener(type, listener)),
  };
}

export type HttpMethod = "GET" | "POST";

export interface TransportRequest {
  /** Absolute https URL on an allowed host, without fragment, already percent-encoded where needed. */
  url: string;
  method: HttpMethod;
  /** Lower-case names. Never "cookie". */
  headers: Readonly<Record<string, string>>;
  /** application/x-www-form-urlencoded body of a POST, else null. */
  body: string | null;
  redirect: "follow" | "manual";
  timeoutMs: number;
  /** Ends the request as a timeout when no answer (a response's head) came within this time; downloads, whose whole limit is long. */
  answerTimeoutMs?: number;
  maxBytes: number;
  signal: AbortSignalLike | null;
  /**
   * The hosts every hop must be on (https, port 443): the transport checks each redirect's URL before sending it, and ends the
   * request as `blocked-host` otherwise. Plain data, so it crosses the Windows app's bridge; without it only the caller checks.
   */
  allowedHosts?: readonly string[];
  /** True: no Cookie header and no Set-Cookie kept (the website probe). */
  anonymous?: boolean;
  /**
   * Called as each hop's answer (a response's head) arrives, with the hop's URL, and again while its body's bytes arrive (at most
   * once a second): the session learns the host is answering while a large body still streams, and that it stopped when the bytes
   * stop (`hostContact.ts`). Stays in the process: a transport over a bridge drops it and calls it with the request's URL.
   */
  onAnswer?: (url: string) => void;
}

export interface TransportResponse {
  status: number;
  /** Final URL after redirects ("follow"), or the request URL ("manual"). Must not be empty. */
  url: string;
  /** Lower-case names; `location` on redirects, `content-type`, `content-length`, `retry-after` where sent. */
  headers: Readonly<Record<string, string>>;
}

export interface TextResponse extends TransportResponse {
  /** The body decoded as text (UTF-8 unless the content type names another charset). */
  body: string;
}

export interface DownloadRequest extends TransportRequest {
  /**
   * Where to stream the body: an opaque file reference chosen by the caller (a temporary file it renames when the download is
   * accepted). The transport may write it for any status; the caller deletes it unless it keeps the file.
   */
  destination: string;
}

export interface DownloadResponse extends TransportResponse {
  /** Bytes written to `destination`. */
  bytes: number;
  /** Hex SHA-256 of the written bytes when the transport computes it while streaming, else null. */
  sha256: string | null;
}

export interface Transport {
  text(request: TransportRequest): Promise<TextResponse>;
  download(request: DownloadRequest): Promise<DownloadResponse>;
  /** Forgets every cookie for these hosts, so the next login starts without an old session (and really sends the password). */
  clearCookies(hosts: readonly string[]): Promise<void>;
}
