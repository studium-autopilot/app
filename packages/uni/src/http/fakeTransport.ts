/**
 * Test helper, not exported: a scripted server behind a fake `fetch`, under the real fetch transport, so tests run the app's own
 * redirect handling and cookie jar. It records every hop the server receives, so tests can assert where a password went.
 */
import type { SessionService } from "../config";
import { createCookieJar } from "./cookieJar";
import { createFetchTransport, type FetchResponseLike } from "./fetchTransport";
import { createSession, type Session } from "./session";
import type { Transport, TransportRequest } from "./transport";
import { parseUrl } from "./url";

export interface FakeReply {
  status?: number;
  headers?: Record<string, string>;
  body?: string;
  /** Set-Cookie values, with `Path=/` where the real server sends it (the jar applies the default-path rule). */
  setCookies?: string[];
}

export interface SentRequest {
  url: string;
  method: string;
  body: string | null;
  /** The caller's redirect mode. On the wire every hop is "manual": the transport follows redirects itself. */
  redirect: string;
  /** Cookie header the transport sent for this hop. */
  cookies: string;
  /** The caller's headers, without the cookie header. */
  headers: Readonly<Record<string, string>>;
}

export type FakeServer = (request: SentRequest) => FakeReply | Promise<FakeReply>;

export interface FakeTransport extends Transport {
  readonly sent: SentRequest[];
  /** Downloads by destination, as text. */
  readonly files: Map<string, string>;
  /** How often `clearCookies` was called. */
  readonly cleared: number;
}

/** Carries the caller's redirect mode through the transport to the fake server; never reaches `sent`. */
const MODE_HEADER = "x-test-redirect";

const web = globalThis as unknown as {
  TextEncoder: new () => { encode(text: string): Uint8Array };
  TextDecoder: new () => { decode(bytes: Uint8Array): string };
};

/** Routes "METHOD host/path" (query ignored) to replies; unknown routes answer 404. */
export function routes(table: Record<string, FakeReply | FakeServer>): FakeServer {
  return (request) => {
    const parsed = parseUrl(request.url);
    const entry = table[`${request.method} ${parsed?.host ?? ""}${parsed?.path ?? ""}`];
    if (!entry) return { status: 404, body: "" };
    return typeof entry === "function" ? entry(request) : entry;
  };
}

export const html = (body: string, extra: FakeReply = {}): FakeReply => ({
  status: 200,
  headers: { "content-type": "text/html; charset=utf-8" },
  body,
  ...extra,
});

export const redirect = (location: string, status = 302, extra: FakeReply = {}): FakeReply => ({
  status,
  headers: { location },
  ...extra,
});

function responseOf(reply: FakeReply): FetchResponseLike {
  const bytes = new web.TextEncoder().encode(reply.body ?? "");
  const headers = new Map(Object.entries(reply.headers ?? {}).map(([name, value]) => [name.toLowerCase(), value]));
  return {
    status: reply.status ?? 200,
    headers: {
      forEach: (callback) => headers.forEach(callback),
      get: (name) => headers.get(name.toLowerCase()) ?? null,
      getSetCookie: () => reply.setCookies ?? [],
    },
    body: null,
    arrayBuffer: async () => bytes.slice().buffer as ArrayBuffer,
  };
}

export function createFakeTransport(server: FakeServer, options: { finalUrl?: "report" | "omit" } = {}): FakeTransport {
  const sent: SentRequest[] = [];
  const files = new Map<string, string>();
  let cleared = 0;
  const transport = createFetchTransport({
    fetch: async (url, init) => {
      const { [MODE_HEADER]: redirect = "follow", cookie = "", ...headers } = init.headers;
      const request: SentRequest = { url, method: init.method, body: init.body, redirect, cookies: cookie, headers };
      sent.push(request);
      return responseOf(await server(request));
    },
    jar: createCookieJar(),
    clock: { now: () => 0 },
    openWriter: async (destination) => {
      let text = "";
      return {
        write: async (bytes) => void (text += new web.TextDecoder().decode(bytes)),
        close: async () => void files.set(destination, text),
      };
    },
  });
  const tagged = <R extends TransportRequest>(request: R): R => ({
    ...request,
    headers: { ...request.headers, [MODE_HEADER]: request.redirect },
  });
  // "omit" breaks the contract on purpose: the session must refuse a response without a final URL.
  const reported = <R extends { url: string }>(response: R): R =>
    options.finalUrl === "omit" ? { ...response, url: "" } : response;

  return {
    sent,
    files,
    get cleared() {
      return cleared;
    },
    text: async (request) => reported(await transport.text(tagged(request))),
    download: async (request) => reported(await transport.download(tagged(request))),
    clearCookies: async (hosts) => {
      cleared++;
      await transport.clearCookies(hosts);
    },
  };
}

/** A session over a fake transport, without throttle delays. */
export function fakeSession(
  server: FakeServer,
  service: SessionService = "ilias",
  options: { finalUrl?: "report" | "omit" } = {},
): {
  session: Session;
  transport: FakeTransport;
} {
  const transport = createFakeTransport(server, options);
  const session = createSession({
    service,
    transport,
    throttle: { acquire: async () => () => undefined },
    userAgent: "test",
  });
  return { session, transport };
}

/** Decodes an application/x-www-form-urlencoded body into ordered pairs. */
export function decodeForm(body: string | null): Map<string, string> {
  const fields = new Map<string, string>();
  for (const pair of (body ?? "").split("&").filter(Boolean)) {
    const eq = pair.indexOf("=");
    const decode = (text: string) => decodeURIComponent(text.replace(/\+/g, " "));
    fields.set(decode(eq < 0 ? pair : pair.slice(0, eq)), decode(eq < 0 ? "" : pair.slice(eq + 1)));
  }
  return fields;
}
