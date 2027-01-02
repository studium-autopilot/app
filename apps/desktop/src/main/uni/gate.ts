/**
 * The only way from the renderer to the university: packages/uni's own sessions, run in the main process. Each request goes to
 * the session of the service its URL belongs to (`services.ts`), which checks the request and final URL against that service's
 * allowlist, holds the service's throttle slot (`THROTTLE`) and sets the User-Agent; the
 * fetch under it checks every redirect hop too. Cookies live here, in one jar, never in the renderer. Login POSTs pass the
 * password guard (`password.ts`) and their answers the login rules (`loginWatch.ts`). Whatever the renderer asks, a URL off the
 * allowlists, a placeholder in the wrong place or a password the rules hold back ends as `blocked-host` before anything is sent.
 */
import type { Clock } from "@studium-autopilot/core";
import {
  LIMITS,
  SERVICE_HOSTS,
  THROTTLE,
  UniError,
  createCookieJar,
  createFetchTransport,
  createHostContact,
  createKeptSession,
  createSession,
  createThrottle,
  hostOf,
  isAllowedUrl,
  isUniError,
  type AbortSignalLike,
  type ByteWriter,
  type DownloadResponse,
  type FetchLike,
  type FormField,
  type Session,
  type SessionStore,
  type Sleep,
  type TextResponse,
} from "@studium-autopilot/uni";
import type { WireDownload, WireRequest } from "@studium-autopilot/bridge";
import type { Failure, LoginWatch } from "./loginWatch";
import { preparePasswordForm } from "./password";
import { DESKTOP_SERVICES, serviceOf, type DesktopService } from "./services";

export interface UniGateDeps {
  /** The platform's fetch (Node's in Electron's main process); called once per hop, each hop checked first. */
  fetch: FetchLike;
  clock: Clock;
  sleep: Sleep;
  userAgent: string;
  /** Opens a download's destination (an app path under `tmp/`, confined by `files/documents.ts`). */
  openWriter(destination: string): Promise<ByteWriter>;
  /** The vault: ILIAS's own cookies are kept there across starts (`keptSession.ts` in packages/uni), no others. */
  sessionStore: SessionStore;
  placeholder: string;
  /** The stored password if it was stored with this user name. */
  readStoredPassword(userName: string): Promise<string | null>;
  watch: LoginWatch;
}

export interface UniGate {
  /** `onAnswer` runs as each answer of the university arrives, before its body (the page's session learns the host answers). */
  text(request: WireRequest, signal: AbortSignalLike | null, onAnswer?: () => void): Promise<TextResponse>;
  download(request: WireDownload, signal: AbortSignalLike | null, onAnswer?: () => void): Promise<DownloadResponse>;
  clearCookies(hosts: readonly string[]): Promise<void>;
}

/** A fetch that refuses any hop off the service's allowlist, so a redirect can't reach another host even without a body. */
function hopChecked(fetch: FetchLike, service: DesktopService): FetchLike {
  return (url, init) => {
    if (!isAllowedUrl(url, SERVICE_HOSTS[service]))
      return Promise.reject(new UniError("blocked-host", { host: hostOf(url) }));
    return fetch(url, init);
  };
}

const formOf = (body: string | null): FormField[] | null => (body === null ? null : [...new URLSearchParams(body)]);

/** How a request failed for the login rules: whether the server may have answered (`heard`: an answer's head came). */
function failureOf(error: unknown, heard: boolean): Failure {
  if (heard || !isUniError(error)) return "unread";
  return error.kind === "network" || (error.kind === "timeout" && error.status === null) ? "no-answer" : "unread";
}

export function createUniGate(deps: UniGateDeps): UniGate {
  const jar = createCookieJar();
  const kept = createKeptSession({ jar, store: deps.sessionStore, clock: deps.clock });
  const contact = createHostContact({ clock: deps.clock });
  const sessions = new Map<DesktopService, Session>(
    DESKTOP_SERVICES.map((service) => [
      service,
      createSession({
        service,
        transport: createFetchTransport({
          fetch: hopChecked(deps.fetch, service),
          jar,
          kept,
          clock: deps.clock,
          openWriter: deps.openWriter,
        }),
        throttle: createThrottle(THROTTLE[service], { clock: deps.clock, sleep: deps.sleep }),
        userAgent: deps.userAgent,
        contact,
      }),
    ]),
  );

  const sessionFor = (url: string): [DesktopService, Session] => {
    const service = serviceOf(url);
    const session = service && sessions.get(service);
    if (!service || !session) throw new UniError("blocked-host", { host: hostOf(url) });
    return [service, session];
  };

  return {
    async text(request, signal, onAnswer) {
      const [service, session] = sessionFor(request.url);
      const form = formOf(request.method === "POST" ? (request.body ?? "") : null);
      const prepared = await preparePasswordForm(
        { service, url: request.url, method: request.method, redirect: request.redirect, form },
        { placeholder: deps.placeholder, readStored: deps.readStoredPassword, claim: (s) => deps.watch.claim(s) },
      );
      // The answer to the stored password is read whole, whatever limits the renderer asked: a page cut short decides nothing.
      const stored = prepared.usesStored;
      let heard = false;
      try {
        const page = await session.fetchPage({
          url: request.url,
          ...(prepared.form ? { form: prepared.form } : {}),
          redirect: request.redirect,
          ...(request.anonymous ? { anonymous: true } : {}),
          maxBytes: stored ? Math.max(request.maxBytes, LIMITS.pageMaxBytes) : request.maxBytes,
          timeoutMs: stored ? Math.max(request.timeoutMs, LIMITS.pageTimeoutMs) : request.timeoutMs,
          signal,
          onAnswer: () => {
            heard = true;
            onAnswer?.();
          },
        });
        await deps.watch.answered(service, request.url, page, stored);
        return page;
      } catch (error) {
        await deps.watch.failed(service, request.url, stored, failureOf(error, heard)).catch(() => undefined);
        throw error;
      }
    },

    async download(request, signal, onAnswer) {
      if (request.method !== "GET" || request.body !== null)
        throw new UniError("protocol", { host: hostOf(request.url) });
      const [service, session] = sessionFor(request.url);
      if (request.url.includes(deps.placeholder)) throw new UniError("blocked-host", { host: hostOf(request.url) });
      // A download of the page the login's redirect leads to is never its answer: that page is read as text only.
      try {
        return await session.download({
          url: request.url,
          destination: request.destination,
          maxBytes: request.maxBytes,
          signal,
          ...(onAnswer ? { onAnswer } : {}),
        });
      } catch (error) {
        await deps.watch.failed(service, request.url, false, "unread").catch(() => undefined);
        throw error;
      }
    },

    async clearCookies(hosts) {
      // Through the sessions, so a renderer can clear only hosts of a service, the way `Session.clearCookies` does.
      for (const service of DESKTOP_SERVICES) {
        if (SERVICE_HOSTS[service].some((host) => hosts.includes(host))) await sessions.get(service)?.clearCookies();
      }
    },
  };
}

/** A `UniError` as data for the bridge; anything else is a network error, so no message with a URL or value leaves. */
export function wireError(
  error: unknown,
  url: string,
): { kind: UniError["kind"]; host: string; status: number | null } {
  if (isUniError(error)) return { kind: error.kind, host: error.host, status: error.status };
  return { kind: "network", host: hostOf(url), status: null };
}
