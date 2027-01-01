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
import { UniError } from "../errors";
import { splitSetCookie, type CookieJar } from "./cookieJar";
import type { KeptSession } from "./keptSession";
import type {
  AbortSignalLike,
  DownloadRequest,
  DownloadResponse,
  TextResponse,
  Transport,
  TransportRequest,
} from "./transport";
import { hostOf, isAllowedUrl, resolveUrl, toRequestUrl } from "./url";

/** What this file uses of the platform: Hermes and Node both provide it, but the packages compile against ES2022 only. */
import { concat, dropLate, guard, readBody, reporting, web } from "./fetchBody";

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
  /** Keeps the ILIAS session in `jar` across app starts; without it the jar starts empty. */
  kept?: KeptSession;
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
function checkHop(request: TransportRequest, url: string): void {
  if (request.allowedHosts && !isAllowedUrl(url, request.allowedHosts))
    throw new UniError("blocked-host", { host: hostOf(url) });
}

export function createFetchTransport(deps: FetchTransportDeps): FetchTransport {
  /** Sends the request, following redirects here when asked to; returns the final response with its URL. */
  async function exchange(request: TransportRequest, run: ReturnType<typeof guard>): Promise<Hop> {
    let url = request.url;
    let method = request.method;
    let body = request.body;
    const headers: Record<string, string> = { ...request.headers };
    if (!request.anonymous) await deps.kept?.ready();
    const startedAt = deps.jar.clears();
    for (let hop = 0; hop < MAX_HOPS; hop++) {
      await dropLate(run, url, null);
      checkHop(request, url);
      delete headers.cookie;
      const cookie = request.anonymous ? null : deps.jar.header(url, deps.clock.now());
      if (cookie) headers.cookie = cookie;
      const response = await deps.fetch(url, {
        method,
        headers: { ...headers },
        body,
        redirect: "manual",
        credentials: "omit",
        signal: run.signal,
      });
      await dropLate(run, url, response);
      run.answered(response.status);
      request.onAnswer?.(url);
      if (!request.anonymous) {
        deps.jar.store(url, setCookiesOf(response), deps.clock.now(), startedAt);
        deps.kept?.changed();
      }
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
            const length = await readBody(
              hop.response,
              url,
              request.maxBytes,
              reporting(request, url, deps.clock, async (chunk) => void chunks.push(chunk)),
            );
            // ILIAS, the IdP and Alma serve UTF-8 (every captured page says so).
            return {
              status: hop.response.status,
              url,
              headers: headersOf(hop.response),
              body: utf8.decode(concat(chunks, length)),
            };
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
      if (deps.kept) await deps.kept.clear(hosts);
      else deps.jar.clear(hosts);
    },

    async get(url, maxBytes) {
      const headers = { accept: "application/json" };
      // The first step of every refresh: a host that doesn't answer (Wi-Fi without internet) ends it as quickly as ILIAS would.
      const request: TransportRequest = {
        url,
        method: "GET",
        headers,
        body: null,
        redirect: "follow",
        timeoutMs: PLAIN_GET_TIMEOUT_MS,
        answerTimeoutMs: LIMITS.firstAnswerTimeoutMs,
        maxBytes,
        signal: null,
      };
      const run = guard(request, deps.clock);
      try {
        return await run.within(
          (async () => {
            const response = await deps.fetch(url, {
              method: "GET",
              headers,
              body: null,
              redirect: "follow",
              credentials: "omit",
              signal: run.signal,
            });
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
