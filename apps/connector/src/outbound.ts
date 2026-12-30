/**
 * The Worker's only outbound requests. Client metadata documents (CIMD) are fetched on a stranger's say-so, so the URL check in
 * the package (`isMetadataUrl`) is joined here by what only the fetch can enforce: redirects never followed (a public URL must not
 * bounce to a private one), at most `METADATA_MAX_BYTES` read, at most `METADATA_TIMEOUT_MS` in all, no cookies or credentials.
 * Central data is fetched only from its own host, the Studierendenwerk's meal plans and opening hours only as exactly a canteen's
 * feed URL and its two overview pages.
 */
import {
  METADATA_MAX_BYTES,
  METADATA_TIMEOUT_MS,
  type MetadataFetch,
  type MetadataFetcher,
} from "@studium-autopilot/connector";
import { CENTRAL_BASE_URL, type Clock, type HttpBytes } from "@studium-autopilot/core";
import {
  CANTEENS,
  CODE_URL,
  MENSA_HOST,
  UniError,
  type Sleep,
  type Throttle,
  type Transport,
} from "@studium-autopilot/uni";

type Fetch = (input: string, init: RequestInit) => Promise<Response>;

const CENTRAL_TIMEOUT_MS = 10_000;
const CENTRAL_MAX_BYTES = 4 * 1024 * 1024;
/** The feed answers within a second (about 80 KB), an overview of opening hours too (about 140 KB). */
export const MENSA_TIMEOUT_MS = 5_000;
/**
 * How long the mensa source counts a fetch as running (`createMensaSource`'s `runningMs`). Longer than a fetch can take, its wait
 * for the start included (a plan and the opening hours start a second apart, `mensaStarts`), so a fetch that runs to its end is
 * the only one; one still unsettled then was cut off with its request and holds back no other canteen. Both inside the 30 s
 * Cloudflare keeps a disconnected client's work alive (`mensaOutbound.test.ts`).
 */
export const MENSA_RUNNING_MS = 10_000;
/**
 * About three times a large Mensa's three weeks (Morgenstelle's feed: 78 KB). The app's reader takes 2 MB, but reading that much
 * costs a request far more than Free's 10 ms of CPU, and a request ended for CPU never records the plan or the failure, so the
 * next call would ask the site again (docs/connector.md).
 */
export const MENSA_MAX_BYTES = 256 * 1024;

/** The body up to `max` bytes, or null past it; the rest is never read. */
export async function readCapped(response: Request | Response, max: number): Promise<Uint8Array | null> {
  if (Number(response.headers.get("content-length") ?? "0") > max) {
    await response.body?.cancel();
    return null;
  }
  const reader = response.body?.getReader();
  if (!reader) return new Uint8Array();
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > max) {
      await reader.cancel();
      return null;
    }
    chunks.push(value);
  }
  const out = new Uint8Array(size);
  let at = 0;
  for (const chunk of chunks) {
    out.set(chunk, at);
    at += chunk.length;
  }
  return out;
}

const isTimeout = (error: unknown) =>
  error instanceof Error && (error.name === "TimeoutError" || error.name === "AbortError");

export function metadataFetcher(fetch: Fetch): MetadataFetcher {
  return {
    async get(url): Promise<MetadataFetch> {
      try {
        const response = await fetch(url, {
          method: "GET",
          redirect: "manual",
          headers: { accept: "application/json" },
          signal: AbortSignal.timeout(METADATA_TIMEOUT_MS),
        });
        // "manual" gives the 3xx itself (Workers) or an opaque redirect with status 0 (browsers' fetch).
        if (response.status === 0 || (response.status >= 300 && response.status < 400)) {
          await response.body?.cancel();
          return { kind: "failed", reason: "redirect" };
        }
        const bytes = await readCapped(response, METADATA_MAX_BYTES);
        if (bytes === null) return { kind: "failed", reason: "too-large" };
        return { kind: "ok", status: response.status, body: new TextDecoder("utf-8", { fatal: false }).decode(bytes) };
      } catch (error) {
        return { kind: "failed", reason: isTimeout(error) ? "timeout" : "network" };
      }
    },
  };
}

/** GET for `fetchCentralData`: only below the central data's base URL. */
export function centralGet(fetch: Fetch): (url: string) => Promise<HttpBytes> {
  return async (url) => {
    if (!url.startsWith(CENTRAL_BASE_URL)) throw new Error("Not the central data.");
    const response = await fetch(url, {
      method: "GET",
      redirect: "manual",
      signal: AbortSignal.timeout(CENTRAL_TIMEOUT_MS),
    });
    const bytes =
      response.status === 200
        ? await readCapped(response, CENTRAL_MAX_BYTES)
        : (await response.body?.cancel(), new Uint8Array());
    if (bytes === null) throw new Error("Central file too large.");
    return { status: response.status, bytes };
  };
}

/** Names the software and where its code is, never a person: the site's logs see this and Cloudflare's address. */
export const mensaUserAgent = (version: string) => `StudiumAutopilot-Connector/${version} (+${CODE_URL})`;

const FEEDS = new Set(CANTEENS.map((canteen) => canteen.feed));
const FEED_URL = new RegExp(
  `^https://${MENSA_HOST.replace(/\./g, "[.]")}/wp-json/mealplans/v1/canteens/([0-9]{1,6})[?]lang=de&t=[0-9]{1,12}$`,
);

/** Exactly one canteen's feed as `mealPlanUrl` writes it: the host, the path with a known feed number, `lang=de` and the minute. */
export function isMensaFeedUrl(url: string): boolean {
  const feed = FEED_URL.exec(url)?.[1];
  return feed !== undefined && FEEDS.has(feed);
}

const HOURS_URLS = new Set(CANTEENS.map((canteen) => canteen.hoursSource.url));

/** Exactly one of the overviews of opening hours the canteens name (the Mensen, the Cafeterien). */
export const isMensaHoursUrl = (url: string): boolean => HOURS_URLS.has(url);

/**
 * The `mensa` session's transport in the Worker. Stricter than the app's: a GET of a feed or an overview of opening hours and
 * nothing else, a redirect never followed (the 3xx comes back as it is, which the reader takes as unavailable), at most
 * `MENSA_MAX_BYTES` read while it streams, `MENSA_TIMEOUT_MS` in all, no cookies (Workers keep none) and only the session's
 * User-Agent. Failures are `UniError`s with the host only, as the transport contract wants.
 */
export function mensaTransport(fetch: Fetch): Transport {
  return {
    async text(request) {
      const host = MENSA_HOST;
      const hours = isMensaHoursUrl(request.url);
      if (request.method !== "GET" || request.body !== null || !(hours || isMensaFeedUrl(request.url)))
        throw new UniError("blocked-host", { host });
      if (request.signal?.aborted) throw new UniError("aborted", { host });
      const accept = hours ? "text/html" : "application/json";
      const headers = { accept, "user-agent": request.headers["user-agent"] ?? "" };
      const max = Math.min(request.maxBytes, MENSA_MAX_BYTES);
      let response: Response;
      let bytes: Uint8Array | null;
      try {
        response = await fetch(request.url, {
          method: "GET",
          redirect: "manual",
          headers,
          signal: AbortSignal.timeout(Math.min(request.timeoutMs, MENSA_TIMEOUT_MS)),
        });
        bytes = await readCapped(response, max);
      } catch (error) {
        throw new UniError(isTimeout(error) ? "timeout" : "network", { host });
      }
      if (bytes === null) throw new UniError("too-large", { host });
      const answer: Record<string, string> = {};
      response.headers.forEach((value, name) => {
        if (name.toLowerCase() !== "set-cookie") answer[name.toLowerCase()] = value;
      });
      return {
        status: response.status,
        url: request.url,
        headers: answer,
        body: new TextDecoder("utf-8", { fatal: false }).decode(bytes),
      };
    },
    download: async () => {
      throw new UniError("blocked-host", { host: MENSA_HOST });
    },
    clearCookies: async () => undefined,
  };
}

/**
 * The `mensa` session's throttle in the Worker: starts at least `spacingMs` apart, each caller waiting on a timer of its own. It
 * holds no slot and keeps no queue, unlike the app's `createThrottle`: in workerd a request that waits on a promise of its own
 * which only another request resolves is cancelled as hung, and a slot handed to it then is lost for the isolate's life. One
 * fetch at a time is the mensa source's rule (`createMensaSource`), which answers `busy` for another canteen while one runs.
 */
export function mensaStarts(spacingMs: number, deps: { clock: Clock; sleep: Sleep }): Throttle {
  let nextStart = 0;
  return {
    async acquire() {
      const now = deps.clock.now();
      const start = Math.max(now, nextStart);
      nextStart = start + spacingMs;
      if (start > now) await deps.sleep(start - now);
      return () => undefined;
    },
  };
}
