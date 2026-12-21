/**
 * The `Transport` over any WHATWG-style fetch: the app passes expo/fetch, the live canary Node's fetch, tests a fake. Per the
 * contract in `transport.ts`:
 * - every hop goes out with `redirect: "manual"` and `credentials: "omit"`, so the platform neither follows redirects nor touches
 *   its own cookie store; `follow` redirects are followed here (301/302/303 as GET without body or content type, 307/308 with
 *   both), and cookies live in the JS jar (`cookieJar.ts`), also those of redirect responses;
 * - `maxBytes` is enforced while the body streams in, `timeoutMs` and the caller's signal abort the request;
 * - failures are `UniError`s with the host only;
 * - with `allowedHosts`, every hop's URL is checked before it is sent (and before a download's file is opened): a redirect to
 *   another host or to plain http ends the request as `blocked-host`, so neither cookies nor a body reach it.
 *
 * Why not the platform's cookie store: expo/fetch copies the stored cookies of the first URL into a manual `Cookie` header that a
 * redirect then carries to the next host, and it can't forget one host's cookies, which `clearCookies` must do.
 */
import type { Clock } from "@studium-autopilot/core";
import { LIMITS } from "../config";
import { UniError, isUniError } from "../errors";
import { splitSetCookie, type CookieJar } from "./cookieJar";
import type { AbortSignalLike, DownloadRequest, DownloadResponse, TextResponse, Transport, TransportRequest } from "./transport";
import { hostOf, isAllowedUrl, resolveUrl, toRequestUrl } from "./url";

/** What this file uses of the platform: Hermes and Node both provide it, but the packages compile against ES2022 only. */
interface Platform {
  AbortController: new () => { readonly signal: AbortSignalLike; abort(): void };
  TextDecoder: new () => { decode(bytes: Uint8Array): string };
  setTimeout(run: () => void, ms: number): unknown;
  clearTimeout(timer: unknown): void;
}
const web = globalThis as unknown as Platform;

/** The part of a response body stream (`ReadableStream<Uint8Array>`) this file reads. */
export interface ByteStream {
  getReader(): { read(): Promise<{ done: boolean; value?: Uint8Array | undefined }>; cancel(): Promise<void> };
  cancel(): Promise<void>;
}

export interface FetchResponseLike {
  readonly status: number;
  readonly headers: {
    forEach(callback: (value: string, name: string) => void): void;
    get(name: string): string | null;
    getSetCookie?: () => string[];
  };
  readonly body: ByteStream | null;
  arrayBuffer(): Promise<ArrayBuffer>;
}

export interface FetchInit {
  method: string;
  headers: Record<string, string>;
  body: string | null;
  redirect: "manual" | "follow";
  credentials: "omit";
  /** The platform's own `AbortSignal` (made by its `AbortController`), typed by what this package uses. */
  signal: AbortSignalLike;
}

export type FetchLike = (url: string, init: FetchInit) => Promise<FetchResponseLike>;

export interface ByteWriter {
  write(bytes: Uint8Array): Promise<void>;
  close(): Promise<void>;
}

export interface FetchTransportDeps {
  fetch: FetchLike;
  jar: CookieJar;
  clock: Clock;
  /** Opens the caller's download destination for writing (truncating it). */
  openWriter(destination: string): Promise<ByteWriter>;
}

export interface FetchTransport extends Transport {
  /** A plain GET without cookies, platform redirects and a size cap (the central data). Throws on network errors. */
  get(url: string, maxBytes: number): Promise<{ status: number; bytes: Uint8Array }>;
}

const REDIRECTS = new Set([301, 302, 303, 307, 308]);
const MAX_HOPS = 20;
const PLAIN_GET_TIMEOUT_MS = 60_000;
const utf8 = new web.TextDecoder();

interface Hop {
  response: FetchResponseLike;
  url: string;
}

function headersOf(response: FetchResponseLike): Record<string, string> {
  const out: Record<string, string> = {};
  response.headers.forEach((value, name) => {
    const key = name.toLowerCase();
    if (key !== "set-cookie") out[key] = value;
  });
  return out;
}

function setCookiesOf(response: FetchResponseLike): string[] {
  const list = response.headers.getSetCookie?.();
  if (list && list.length) return list;
  const combined = response.headers.get("set-cookie");
  return combined ? splitSetCookie(combined) : [];
}

/**
 * Aborts on the caller's signal and on the time limit; `fail` turns any thrown value into the right `UniError`. A timeout keeps
 * the status of the last answer (`answered`), so a server that answered slowly never reads like one that never answered. A
 * failure at or after the limit counts as the timeout even when the platform's own timer of the same length fired first and
 * reported a plain error (NSURLSession's default is 60 s, like the page limit). `within` ends the work at the limit or the
 * caller's abort even when the platform's fetch doesn't heed its signal: the limit is this file's, not the platform's. The work
 * raced runs on, so it asks `over` before each step that would act on a late answer (`dropLate`).
 */
function guard(request: TransportRequest, clock: Clock) {
  const controller = new web.AbortController();
  const startedAt = clock.now();
  let timedOut = false;
  let answer: number | null = null;
  let stop: (reason: Error) => void = () => undefined;
  const stopped = new Promise<never>((_, reject) => {
    stop = reject;
  });
  // Raced only while the work runs; a stop after it settled has nobody to tell.
  stopped.catch(() => undefined);
  const onAbort = () => {
    controller.abort();
    stop(new Error("aborted"));
  };
  const expire = () => {
    timedOut = true;
    controller.abort();
    stop(new Error("time limit"));
  };
  const timer = web.setTimeout(expire, request.timeoutMs);
  const answerTimer = request.answerTimeoutMs === undefined ? null : web.setTimeout(expire, request.answerTimeoutMs);
  request.signal?.addEventListener("abort", onAbort);
  if (request.signal?.aborted) onAbort();
  return {
    signal: controller.signal,
    /** `work`, or the stop at the limit or the caller's abort, whichever comes first. */
    within: <T>(work: Promise<T>): Promise<T> => Promise.race([work, stopped]),
    /** The limit passed or the caller aborted: a body still arriving must not be written on. */
    over: () => timedOut || request.signal?.aborted === true,
    answered(status: number) {
      answer = status;
      if (answerTimer !== null) web.clearTimeout(answerTimer);
    },
    done() {
      web.clearTimeout(timer);
      if (answerTimer !== null) web.clearTimeout(answerTimer);
      request.signal?.removeEventListener("abort", onAbort);
    },
    fail(error: unknown, url: string): UniError {
      const host = hostOf(url);
      if (request.signal?.aborted) return new UniError("aborted", { host });
      if (isUniError(error) && !timedOut) return error;
      const limit = answer === null ? Math.min(request.timeoutMs, request.answerTimeoutMs ?? request.timeoutMs) : request.timeoutMs;
      if (timedOut || clock.now() - startedAt >= limit) return new UniError("timeout", answer === null ? { host } : { host, status: answer });
      return new UniError("network", { host });
    },
  };
}

/**
 * Throws once the run is `over`, cancelling `response`'s body if there is one: the caller has its error already, so an answer
 * that comes after it is dropped before it can store cookies, send the next hop (outside the throttle slot the session gave
 * back) or reopen a download file the caller deleted.
 */
async function dropLate(run: { over(): boolean }, url: string, response: FetchResponseLike | null): Promise<void> {
  if (!run.over()) return;
  await response?.body?.cancel().catch(() => undefined);
  throw new UniError("aborted", { host: hostOf(url) });
}

/** How often at most a body's arriving bytes count as an answer of its host (`TransportRequest.onAnswer`). */
const BODY_ANSWER_MS = 1_000;

/**
 * `sink`, which also reports the body's bytes as answers of `url` while they arrive, at most once every `BODY_ANSWER_MS`: a host
 * sending a large file keeps answering as long as bytes come, and stops when they stop (a connection that stalls when eduVPN drops).
 */
function reporting(request: TransportRequest, url: string, clock: Clock, sink: (chunk: Uint8Array) => Promise<void>) {
  let last = clock.now();
  return async (chunk: Uint8Array) => {
    const now = clock.now();
    if (request.onAnswer && now - last >= BODY_ANSWER_MS) {
      last = now;
      request.onAnswer(url);
    }
    await sink(chunk);
  };
}

/** Streams the body to `sink`, stopping as soon as it grows past `maxBytes`. */
async function readBody(response: FetchResponseLike, url: string, maxBytes: number, sink: (chunk: Uint8Array) => Promise<void>): Promise<number> {
  const declared = Number(response.headers.get("content-length") ?? "");
  if (Number.isFinite(declared) && declared > maxBytes) throw new UniError("too-large", { host: hostOf(url), bytes: declared });
  if (!response.body) {
    const bytes = new Uint8Array(await response.arrayBuffer());
    if (bytes.length > maxBytes) throw new UniError("too-large", { host: hostOf(url), bytes: bytes.length });
    await sink(bytes);
    return bytes.length;
  }
  const reader = response.body.getReader();
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done || !value) break;
    total += value.length;
    if (total > maxBytes) {
      await reader.cancel().catch(() => undefined);
      throw new UniError("too-large", { host: hostOf(url), bytes: total });
    }
    await sink(value);
  }
  return total;
}

function concat(chunks: readonly Uint8Array[], length: number): Uint8Array {
  const out = new Uint8Array(length);
  let offset = 0;
  for (const chunk of chunks) {
    out.set(chunk, offset);
    offset += chunk.length;
  }
  return out;
}

/** Throws `blocked-host` when the request names its allowed hosts and `url` isn't an https URL on one of them. */
function checkHop(request: TransportRequest, url: string): void {
  if (request.allowedHosts && !isAllowedUrl(url, request.allowedHosts)) throw new UniError("blocked-host", { host: hostOf(url) });
}

export function createFetchTransport(deps: FetchTransportDeps): FetchTransport {
  /** Sends the request, following redirects here when asked to; returns the final response with its URL. */
  async function exchange(request: TransportRequest, run: ReturnType<typeof guard>): Promise<Hop> {
    let url = request.url;
    let method = request.method;
    let body = request.body;
    const headers: Record<string, string> = { ...request.headers };
    for (let hop = 0; hop < MAX_HOPS; hop++) {
      await dropLate(run, url, null);
      checkHop(request, url);
      delete headers.cookie;
      const cookie = request.anonymous ? null : deps.jar.header(url, deps.clock.now());
      if (cookie) headers.cookie = cookie;
      const response = await deps.fetch(url, { method, headers: { ...headers }, body, redirect: "manual", credentials: "omit", signal: run.signal });
      await dropLate(run, url, response);
      run.answered(response.status);
      request.onAnswer?.(url);
      if (!request.anonymous) deps.jar.store(url, setCookiesOf(response), deps.clock.now());
      const location = response.headers.get("location");
      if (request.redirect === "manual" || !REDIRECTS.has(response.status) || !location) return { response, url };
      await response.body?.cancel().catch(() => undefined);
      const next = resolveUrl(location, url);
      if (!next) throw new UniError("protocol", { host: hostOf(url) });
      if (response.status !== 307 && response.status !== 308) {
        method = "GET";
        body = null;
        delete headers["content-type"];
      }
      url = toRequestUrl(next);
    }
    throw new UniError("network", { host: hostOf(url) });
  }

  return {
    async text(request): Promise<TextResponse> {
      const run = guard(request, deps.clock);
      let url = request.url;
      try {
        return await run.within(
          (async () => {
            const hop = await exchange(request, run);
            url = hop.url;
            const chunks: Uint8Array[] = [];
            const length = await readBody(hop.response, url, request.maxBytes, reporting(request, url, deps.clock, async (chunk) => void chunks.push(chunk)));
            // ILIAS, the IdP and Alma serve UTF-8 (every captured page says so).
            return { status: hop.response.status, url, headers: headersOf(hop.response), body: utf8.decode(concat(chunks, length)) };
          })(),
        );
      } catch (error) {
        throw run.fail(error, url);
      } finally {
        run.done();
      }
    },

    async download(request: DownloadRequest): Promise<DownloadResponse> {
      const run = guard(request, deps.clock);
      let url = request.url;
      try {
        return await run.within(
          (async () => {
            const hop = await exchange(request, run);
            url = hop.url;
            await dropLate(run, url, hop.response);
            checkHop(request, url);
            const writer = await deps.openWriter(request.destination);
            let bytes: number;
            try {
              // Past the limit nothing more is written: the caller deletes the file it gave up on, and a late chunk must not bring it back.
              bytes = await readBody(
                hop.response,
                url,
                request.maxBytes,
                reporting(request, url, deps.clock, async (chunk) => {
                  if (run.over()) throw new UniError("aborted", { host: hostOf(url) });
                  await writer.write(chunk);
                }),
              );
            } finally {
              await writer.close();
            }
            // SHA-256 comes from the file afterwards (native, streaming): see `FileSystem.hashFile`.
            return { status: hop.response.status, url, headers: headersOf(hop.response), bytes, sha256: null };
          })(),
        );
      } catch (error) {
        throw run.fail(error, url);
      } finally {
        run.done();
      }
    },

    async clearCookies(hosts) {
      deps.jar.clear(hosts);
    },

    async get(url, maxBytes) {
      const headers = { accept: "application/json" };
      // The first step of every refresh: a host that doesn't answer (Wi-Fi without internet) ends it as quickly as ILIAS would.
      const request: TransportRequest = {
        url, method: "GET", headers, body: null, redirect: "follow", timeoutMs: PLAIN_GET_TIMEOUT_MS, answerTimeoutMs: LIMITS.firstAnswerTimeoutMs, maxBytes, signal: null,
      };
      const run = guard(request, deps.clock);
      try {
        return await run.within(
          (async () => {
            const response = await deps.fetch(url, { method: "GET", headers, body: null, redirect: "follow", credentials: "omit", signal: run.signal });
            run.answered(response.status);
            const chunks: Uint8Array[] = [];
            const length = await readBody(response, url, maxBytes, async (chunk) => void chunks.push(chunk));
            return { status: response.status, bytes: concat(chunks, length) };
          })(),
        );
      } catch (error) {
        throw run.fail(error, url);
      } finally {
        run.done();
      }
    },
  };
}
