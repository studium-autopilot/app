/**
 * Test helper, not exported: the network outside the university since 13.11.2026, under the real fetch transport (cookie jar,
 * redirects, time limits). ILIAS and Alma take the connection and never answer, so the transport's own limit ends the request as
 * on the device; every other host (the university's website, the IdP) answers through `server`. `place` moves the device:
 * "offline" leaves every host silent, "campus" lets every host answer (on campus, or on eduVPN). With `slow`, a host sends its
 * head and then never its body. Tests pass the limits with Vitest's fake timers.
 */
import { ALMA_HOST, ILIAS_HOST, type SessionService } from "../config";
import { createCookieJar } from "./cookieJar";
import type { FakeReply, FakeServer, SentRequest } from "./fakeTransport";
import { createFetchTransport, type FetchInit, type FetchResponseLike } from "./fetchTransport";
import { createHostContact, type HostContact } from "./hostContact";
import { createSession, type Session } from "./session";
import { createTimeoutProbe, type TimeoutProbe } from "./timeoutProbe";
import type { Transport } from "./transport";
import { hostOf } from "./url";

export type Place = "outside" | "offline" | "campus";

export interface ClosedNetwork {
  transport: Transport;
  /** Every request that went out, answered or not, in order. */
  readonly sent: SentRequest[];
  place: Place;
  /** Hosts that answer with a head and then never send the body. */
  slow: Set<string>;
  /** Requests sent to a host. */
  count(host: string): number;
}

const CLOSED = new Set([ILIAS_HOST, ALMA_HOST]);

const web = globalThis as unknown as { TextEncoder: new () => { encode(text: string): Uint8Array } };

/** Never settles until the transport aborts it, as a connection the network drops. */
const silence = (init: FetchInit) =>
  new Promise<never>((_, reject) => init.signal.addEventListener("abort", () => reject(new Error("The operation was aborted."))));

function responseOf(reply: FakeReply, init: FetchInit, slow: boolean): FetchResponseLike {
  const headers = new Map(Object.entries(reply.headers ?? {}).map(([name, value]) => [name.toLowerCase(), value]));
  const bytes = new web.TextEncoder().encode(reply.body ?? "");
  return {
    status: reply.status ?? 200,
    headers: {
      forEach: (callback) => headers.forEach(callback),
      get: (name) => headers.get(name.toLowerCase()) ?? null,
      getSetCookie: () => reply.setCookies ?? [],
    },
    body: null,
    arrayBuffer: () => (slow ? silence(init) : Promise.resolve(bytes.slice().buffer as ArrayBuffer)),
  };
}

export function createClosedNetwork(server: FakeServer, place: Place = "outside"): ClosedNetwork {
  const sent: SentRequest[] = [];
  const network: ClosedNetwork = {
    sent,
    place,
    slow: new Set(),
    count: (host) => sent.filter((request) => hostOf(request.url) === host).length,
    transport: createFetchTransport({
      fetch: async (url, init) => {
        const { cookie = "", ...headers } = init.headers;
        const request: SentRequest = { url, method: init.method, body: init.body, redirect: init.redirect, cookies: cookie, headers };
        sent.push(request);
        const host = hostOf(url);
        if (network.place === "offline" || (network.place === "outside" && CLOSED.has(host))) return silence(init);
        return responseOf(await server(request), init, network.slow.has(host));
      },
      jar: createCookieJar(),
      clock: { now: () => 0 },
      openWriter: async () => ({ write: async () => undefined, close: async () => undefined }),
    }),
  };
  return network;
}

const free = { acquire: async () => () => undefined };

/**
 * ILIAS and Alma sessions with the probe and the hosts' last answers, as the app wires them; `clock` drives the probe's reuse of
 * an answer and how long an answer keeps a host's whole limit. `contact: false` leaves the hosts' answers out (a page waits its
 * whole limit, as the canary's do).
 */
export function probedSessions(network: ClosedNetwork, clock: { now(): number }, { contact = true } = {}): {
  ilias: Session;
  alma: Session;
  uniWeb: Session;
  probe: TimeoutProbe;
  contact: HostContact | null;
} {
  const hosts = contact ? createHostContact({ clock }) : null;
  const session = (service: SessionService, probe: TimeoutProbe | null) =>
    createSession({ service, transport: network.transport, throttle: free, userAgent: "test", probe, contact: probe ? hosts : null });
  const uniWeb = session("uni-web", null);
  const probe = createTimeoutProbe({ session: uniWeb, clock });
  return { ilias: session("ilias", probe), alma: session("alma", probe), uniWeb, probe, contact: hosts };
}

