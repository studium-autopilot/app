/**
 * HTTP to our sync relay (docs/relay.md, AGENTS.md › Promises): only `<origin>/v1/sync/<route>` for the relay's own routes, only
 * HTTPS with the system's certificate check, without cookies, without following a redirect, and each request under a time limit
 * that covers its answer's body too. A request to anything else is never sent, and an answer from another address, one past its
 * time, one larger than any the relay gives or one whose body ends short of its `Content-Length` counts as none: a body is read
 * from its stream (expo/fetch's and Node's give one) and no further than that size, so a server that sends more can't make the
 * device download it. The device token goes only into
 * the `Authorization` header the caller passes; nothing here logs, keeps or reports a header or a body. The device passes
 * expo/fetch (NSURLSession).
 */
import { SYNC_PREFIX } from "@studium-autopilot/relay";

/** The relay's routes below `/v1/sync/`: what `packages/relay/src/server/relay.ts` serves, a pathId and a slot as its ids are. */
const ROUTE =
  /^(?:challenge|space|join|join\/claim|label|files|files\/[A-Za-z0-9_-]{22}|devices\/[A-Za-z0-9_-]{1,64})$/;
/** An origin as the config names it: `https://` and a host, no port, path, user or query. */
const ORIGIN = /^https:\/\/[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/;
/** The longest any request may take: a 4 MB upload at 100 kB/s, inside the server's 5-minute claim. */
export const MAX_RELAY_REQUEST_MS = 4 * 60_000;
/** A sealed file is at most 4 MB and a listing far less: an answer past this is no answer of the relay's. */
const MAX_ANSWER_BYTES = 5 * 1024 * 1024;

export type RelayMethod = "GET" | "PUT" | "POST" | "DELETE";

export interface RelayHttpRequest {
  method: RelayMethod;
  /** Below `/v1/sync/`: `files`, `files/<pathId>`, `devices/<slot>`, `label`, `join`, `join/claim`, `space`, `challenge`. */
  path: string;
  headers: Readonly<Record<string, string>>;
  body?: Uint8Array | string;
  /** The longest this request may take, its answer's body included; at most `MAX_RELAY_REQUEST_MS`. */
  timeoutMs: number;
}

export interface RelayHttpAnswer {
  status: number;
  header(name: string): string | null;
  body: Uint8Array;
}

/** The relay's answer; null when there was none (offline, past its time, a certificate iOS refused, a redirect, another address). */
export type RelayHttp = (request: RelayHttpRequest) => Promise<RelayHttpAnswer | null>;

/** What of a response's body stream this reads. */
export interface RelayBodyStream {
  getReader(): {
    read(): Promise<{ done: boolean; value?: Uint8Array | undefined }>;
    cancel(reason?: unknown): Promise<void>;
  };
}

/** What of `fetch` this uses; the global one and expo/fetch both fit. `body`: the answer as a stream, where the platform gives one. */
export type RelayFetch = (
  url: string,
  init: {
    method: RelayMethod;
    headers: Readonly<Record<string, string>>;
    body?: Uint8Array | string;
    credentials: "omit";
    redirect: "error";
    signal: AbortSignal;
  },
) => Promise<{
  status: number;
  url: string;
  headers: { get(name: string): string | null };
  body?: RelayBodyStream | null;
  arrayBuffer(): Promise<ArrayBuffer>;
}>;

/**
 * The answer's bytes, or null once they pass `max`: read from the stream chunk by chunk, stopping (and cancelling it) at the first
 * chunk past `max`; a platform without a stream gives the body whole, checked after.
 */
export async function bodyWithin(
  response: Pick<Awaited<ReturnType<RelayFetch>>, "body" | "arrayBuffer">,
  max: number,
): Promise<Uint8Array | null> {
  if (!response.body) {
    const whole = new Uint8Array(await response.arrayBuffer());
    return whole.length > max ? null : whole;
  }
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let length = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    if (!value) continue;
    length += value.length;
    if (length > max) {
      void reader.cancel().catch(() => undefined);
      return null;
    }
    chunks.push(value);
  }
  const bytes = new Uint8Array(length);
  let at = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, at);
    at += chunk.length;
  }
  return bytes;
}

/**
 * A body that ended before the length its `Content-Length` declared: the connection was lost on the way without an error, and the
 * bytes are part of an answer, never all of it. Not judged where the length doesn't count the bytes read: an answer without a body
 * (204, a 304 may declare the full answer's length) or one the platform decoded from a `Content-Encoding` (the length counts the
 * encoded bytes).
 */
function cutShort(response: Awaited<ReturnType<RelayFetch>>, declared: number, received: number): boolean {
  if (response.status === 204 || response.status === 304) return false;
  const encoding = response.headers.get("content-encoding")?.trim().toLowerCase() ?? "identity";
  return encoding === "identity" && received < declared;
}

/** HTTP to the relay at `origin` (`RELAY_ORIGIN`); an origin that isn't plain `https://<host>` sends nothing at all. */
export function relayHttp(origin: string, send: RelayFetch): RelayHttp {
  const root = ORIGIN.test(origin) ? `${origin}${SYNC_PREFIX}` : null;
  return async ({ method, path, headers, body, timeoutMs }) => {
    if (root === null || !ROUTE.test(path) || !(timeoutMs > 0)) return null;
    const url = `${root}${path}`;
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;
    // The time limit ends the call whatever the platform's fetch does with the abort (a body that never ends included).
    const late = new Promise<null>((resolve) => {
      timer = setTimeout(
        () => {
          controller.abort();
          resolve(null);
        },
        Math.min(timeoutMs, MAX_RELAY_REQUEST_MS),
      );
    });
    const exchange = async (): Promise<RelayHttpAnswer | null> => {
      const response = await send(url, {
        method,
        headers,
        ...(body !== undefined ? { body } : {}),
        credentials: "omit",
        redirect: "error",
        signal: controller.signal,
      });
      // An answer that is none: its body is never read, and the abort ends the transfer the platform would otherwise finish.
      if (response.url && response.url !== url) {
        controller.abort();
        return null;
      }
      const declared = Number(response.headers.get("content-length") ?? 0);
      if (!(declared <= MAX_ANSWER_BYTES)) {
        controller.abort();
        return null;
      }
      const bytes = await bodyWithin(response, MAX_ANSWER_BYTES);
      if (bytes === null) {
        controller.abort();
        return null;
      }
      if (cutShort(response, declared, bytes.length)) return null;
      return { status: response.status, header: (name) => response.headers.get(name), body: bytes };
    };
    try {
      return await Promise.race([exchange().catch(() => null), late]);
    } finally {
      clearTimeout(timer);
    }
  };
}
