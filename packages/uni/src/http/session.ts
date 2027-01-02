/**
 * A session talks to one service through a transport. It checks every URL against the service's allowlist before sending and
 * the final URL after the transport followed redirects, holds a throttle slot per request, sets the User-Agent and turns every
 * failure into a `UniError` without bodies, URLs or values.
 *
 * Redirects: the transport follows them ("follow") and checks every hop against the service's hosts (`allowedHosts`) before
 * sending it; a hop elsewhere ends the request as `blocked-host`. The password and SAML POSTs still use "manual": the caller
 * checks the Location itself and follows it as a GET, so a 307/308 can't resend their body even to an allowed host.
 *
 * A request that got no answer at all within its limit asks the session's `probe`, if it has one (ILIAS and Alma in the app):
 * when the university's website answers, the error becomes `vpn-required`, else it stays the timeout. The probe runs after the
 * throttle slot is given back, so it never holds up the service's other requests, and a caller's abort ends the wait for it at
 * once (`aborted`). With a `contact` (the app's sessions), a host that hasn't answered lately has a short limit for its first
 * answer (`hostContact.ts`), so that timeout comes within seconds. The transport reports each answer as it arrives, so a host
 * sending a large file counts as answering the whole time, and a timeout while the host answered other requests stays a timeout.
 */
import { COOKIELESS_SERVICES, LIMITS, SERVICE_HOSTS, type SessionService } from "../config";
import { UniError, isUniError } from "../errors";
import type { HostContact } from "./hostContact";
import type { Lane, Throttle, Urgency } from "./throttle";
import type { TimeoutProbe } from "./timeoutProbe";
import {
  either,
  type AbortSignalLike,
  type DownloadResponse,
  type Transport,
  type TransportRequest,
} from "./transport";
import { assertAllowedUrl, encodeForm, hostOf, isAllowedUrl, toRequestUrl, type FormField } from "./url";

const ACCEPT_PAGE = "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8";
const ACCEPT_LANGUAGE = "de-DE,de;q=0.9,en;q=0.8";

export interface SessionDeps {
  service: SessionService;
  transport: Transport;
  /** The throttle shared by every session of this service. */
  throttle: Throttle;
  /** The lane of every request of this session: "now" for what the student waits for. Default: each request's own, else "page". */
  lane?: Lane;
  userAgent: string;
  /** Tells a timeout from a closed university network (ILIAS and Alma); without it a timeout stays a timeout. */
  probe?: TimeoutProbe | null;
  /** When each host last answered, shared by the app's sessions; without it a request waits its whole limit for an answer. */
  contact?: HostContact | null;
  /** Ends every request of this session, beside each request's own signal: the account's work is given up (signing out). */
  signal?: AbortSignalLike;
}

export interface PageRequest {
  url: string;
  /** Sent as a POST body (application/x-www-form-urlencoded); without it the request is a GET. */
  form?: readonly FormField[];
  /** "follow" (default) or "manual" to receive a 3xx with its Location. */
  redirect?: "follow" | "manual";
  maxBytes?: number;
  /** Default `LIMITS.pageTimeoutMs`. */
  timeoutMs?: number;
  signal?: AbortSignalLike | null;
  /** Called as each answer (a response's head) arrives, before its body (the Windows app tells the page, `desktopTransport.ts`). */
  onAnswer?: () => void;
}

export interface Page {
  status: number;
  /** Final URL, checked against the allowlist. */
  url: string;
  /** Lower-case names, without set-cookie. */
  headers: Readonly<Record<string, string>>;
  body: string;
}

export interface FileRequest {
  /** "file" or "bulk" for one loaded ahead; the session's own lane wins. */
  lane?: Lane;
  /** Raised once the student waits for this file: it goes next. */
  urgency?: Urgency | undefined;
  url: string;
  /** Opaque file reference the transport streams to (see `DownloadRequest`). */
  destination: string;
  maxBytes: number;
  signal?: AbortSignalLike | null;
  /** As `PageRequest.onAnswer`. */
  onAnswer?: () => void;
}

export interface Session {
  readonly service: SessionService;
  readonly hosts: readonly string[];
  isAllowed(url: string): boolean;
  fetchPage(request: PageRequest): Promise<Page>;
  /** Follows redirects; throws `blocked-host` when the file came from elsewhere (the caller deletes `destination`). */
  download(request: FileRequest): Promise<DownloadResponse>;
  clearCookies(): Promise<void>;
}

function cleanHeaders(headers: Readonly<Record<string, string>>): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [name, value] of Object.entries(headers)) {
    const key = name.toLowerCase();
    if (key !== "set-cookie") out[key] = value;
  }
  return out;
}

async function guarded<T>(url: string, signal: AbortSignalLike | null, run: () => Promise<T>): Promise<T> {
  const host = hostOf(url);
  if (signal?.aborted) throw new UniError("aborted", { host });
  try {
    return await run();
  } catch (error) {
    if (isUniError(error)) throw error;
    // Foreign errors may quote the URL with its query (tokens, SAML data): only the kind survives.
    throw new UniError(signal?.aborted ? "aborted" : "network", { host });
  }
}

/**
 * `work`'s result, or "aborted" as soon as `signal` fires: a caller that gives up doesn't wait for it. The work itself runs on
 * (the probe serves every request that timed out with this one).
 */
export function untilAborted<T>(work: Promise<T>, signal: AbortSignalLike | null): Promise<T | "aborted"> {
  if (!signal) return work;
  if (signal.aborted) return Promise.resolve("aborted");
  return new Promise((resolve, reject) => {
    const onAbort = () => resolve("aborted");
    signal.addEventListener("abort", onAbort);
    work.then(resolve, reject).finally(() => signal.removeEventListener("abort", onAbort));
  });
}

export function createSession(deps: SessionDeps): Session {
  const hosts = SERVICE_HOSTS[deps.service];
  const anonymous = COOKIELESS_SERVICES.has(deps.service);

  /**
   * A timeout without any answer becomes `vpn-required` when the probe finds the university's website reachable. This reading
   * exists only because the university's computing centre (ZDV) has let connections from outside its network reach ILIAS and Alma
   * only through eduVPN since 13.11.2026, "until further notice". Remove it with the block (this, `TimeoutProbe`, the kind and
   * the app's hint): after the block an ILIAS or Alma server that hangs while the website answers would still tell the student to
   * connect eduVPN.
   */
  const explain = async (
    error: unknown,
    signal: AbortSignalLike | null,
    heard: (host: string) => boolean,
  ): Promise<unknown> => {
    const probe = deps.probe;
    if (!probe || !isUniError(error) || error.kind !== "timeout" || error.status !== null || signal?.aborted)
      return error;
    // The host answered another request while this one waited (a page held back behind a video ILIAS was still sending): it is
    // reachable, so this is its slowness, not a closed network.
    if (heard(error.host)) return error;
    const answers = await untilAborted(probe.websiteAnswers(), signal);
    if (answers === "aborted") return new UniError("aborted", { host: error.host });
    return answers ? new UniError("vpn-required", { host: error.host }) : error;
  };

  const checkFinal = (requestUrl: string, finalUrl: string): void => {
    if (!finalUrl) throw new UniError("protocol", { host: hostOf(requestUrl) });
    assertAllowedUrl(finalUrl, hosts);
  };

  /** The answer limit for a request to `url` whose whole limit is `limitMs`; null without a `contact` (no limit of its own). */
  const answerLimit = (url: string, limitMs: number): number | null =>
    deps.contact?.answerLimitMs(hostOf(url), limitMs) ?? null;

  /**
   * One request's view of the hosts: `onAnswer` for its transport, which counts each answer, and the body's bytes as they
   * arrive, as an answer of the hop's host; `heard(host)`, whether the request's host answered anything since it began.
   */
  const tracking = (url: string, told?: () => void) => {
    const contact = deps.contact;
    if (!contact) return { onAnswer: told && (() => told()), heard: () => false };
    const heard = contact.watch(hostOf(url));
    return {
      onAnswer: (hop: string) => {
        contact.answered(hostOf(hop));
        told?.();
      },
      heard: (host: string) => host === hostOf(url) && heard(),
    };
  };

  /** The hosts that answered: the request's and, after redirects, the final one. */
  const answered = (...urls: string[]): void => urls.forEach((url) => deps.contact?.answered(hostOf(url)));
  /** An error that came after the server answered: a body too slow (a timeout with the answer's status) or too large. */
  const afterAnswer = (error: unknown): boolean =>
    isUniError(error) && (error.status !== null || error.kind === "too-large");

  const baseRequest = (url: string, accept: string, signal: AbortSignalLike | null): TransportRequest => ({
    url: toRequestUrl(url),
    method: "GET",
    headers: { accept, "accept-language": ACCEPT_LANGUAGE, "user-agent": deps.userAgent },
    body: null,
    redirect: "follow",
    timeoutMs: LIMITS.pageTimeoutMs,
    maxBytes: LIMITS.pageMaxBytes,
    signal,
    allowedHosts: hosts,
    ...(anonymous ? { anonymous: true } : {}),
  });

  return {
    service: deps.service,
    hosts,
    isAllowed: (url) => isAllowedUrl(url, hosts),

    async fetchPage(request) {
      assertAllowedUrl(request.url, hosts);
      const signal = either(request.signal ?? null, deps.signal ?? null);
      const base = baseRequest(request.url, ACCEPT_PAGE, signal);
      const body = request.form ? encodeForm(request.form) : null;
      const timeoutMs = request.timeoutMs ?? LIMITS.pageTimeoutMs;
      const track = tracking(request.url, request.onAnswer);
      try {
        const release = await guarded(request.url, signal, () =>
          deps.throttle.acquire(deps.lane ?? "page", { signal }),
        );
        try {
          // Taken once the slot is ours: a request that waited in the throttle behind one that just answered gets the whole limit.
          const answerMs = answerLimit(request.url, timeoutMs);
          const transportRequest: TransportRequest = {
            ...base,
            method: body === null ? "GET" : "POST",
            headers:
              body === null ? base.headers : { ...base.headers, "content-type": "application/x-www-form-urlencoded" },
            body,
            redirect: request.redirect ?? "follow",
            maxBytes: request.maxBytes ?? LIMITS.pageMaxBytes,
            timeoutMs,
            ...(answerMs !== null && answerMs < timeoutMs ? { answerTimeoutMs: answerMs } : {}),
            ...(track.onAnswer ? { onAnswer: track.onAnswer } : {}),
          };
          const response = await guarded(request.url, signal, () => deps.transport.text(transportRequest));
          answered(request.url, response.url);
          checkFinal(request.url, response.url);
          return {
            status: response.status,
            url: response.url,
            headers: cleanHeaders(response.headers),
            body: response.body,
          };
        } catch (error) {
          if (afterAnswer(error)) answered(request.url);
          throw error;
        } finally {
          release();
        }
      } catch (error) {
        throw await explain(error, signal, track.heard);
      }
    },

    async download(request) {
      assertAllowedUrl(request.url, hosts);
      const signal = either(request.signal ?? null, deps.signal ?? null);
      const track = tracking(request.url, request.onAnswer);
      try {
        const release = await guarded(request.url, signal, () =>
          deps.throttle.acquire(deps.lane ?? request.lane ?? "page", { signal, urgency: request.urgency }),
        );
        try {
          const response = await guarded(request.url, signal, () =>
            deps.transport.download({
              ...baseRequest(request.url, "*/*", signal),
              timeoutMs: LIMITS.fileTimeoutMs,
              // A file may take minutes to arrive, but its first answer at most as long as a page: a closed network shows quickly.
              answerTimeoutMs: answerLimit(request.url, LIMITS.pageTimeoutMs) ?? LIMITS.pageTimeoutMs,
              maxBytes: request.maxBytes,
              destination: request.destination,
              ...(track.onAnswer ? { onAnswer: track.onAnswer } : {}),
            }),
          );
          answered(request.url, response.url);
          checkFinal(request.url, response.url);
          return { ...response, headers: cleanHeaders(response.headers) };
        } catch (error) {
          if (afterAnswer(error)) answered(request.url);
          throw error;
        } finally {
          release();
        }
      } catch (error) {
        throw await explain(error, signal, track.heard);
      }
    },

    clearCookies: () => deps.transport.clearCookies(hosts),
  };
}

/** The server can't serve now (rate limit, maintenance, error): end the run and back off; never count it as "unchanged". */
export interface Unavailable {
  kind: "unavailable";
  status: number;
  retryAfterSeconds: number | null;
}

/** `Unavailable` for 5xx and the given extra statuses (429 for ILIAS; 403 and 429 for Alma, which uses them to brake), else null. */
export function unavailableStatus(
  status: number,
  headers: Readonly<Record<string, string>>,
  extra: readonly number[],
): Unavailable | null {
  return status >= 500 || extra.includes(status)
    ? { kind: "unavailable", status, retryAfterSeconds: retryAfterSeconds(headers) }
    : null;
}

/** Seconds from a Retry-After header in its delay form; null for absent or date values. */
export function retryAfterSeconds(headers: Readonly<Record<string, string>>): number | null {
  const value = (headers["retry-after"] ?? "").trim();
  return /^\d{1,7}$/.test(value) ? Number(value) : null;
}
