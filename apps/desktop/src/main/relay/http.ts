/**
 * HTTP to our sync relay from the main process: the app's own `relayHttp` (`native/relayHttp.ts`: only the relay's routes below
 * `/v1/sync/`, no cookies, no redirect followed, an answer from another address counts as none, a time limit on every request
 * and its body, at most 5 MB read) over Node's fetch, as the university's and the central data's requests go (docs/desktop.md).
 * The address is the app's one relay origin, written in here: nothing the renderer sends names a host or a URL. Node's fetch
 * keeps no cookies and never reads Chromium's proxy settings; with `redirect: "error"` it fails the request at a redirect, which
 * `relayHttp` answers as none.
 */
import {
  relayHttp,
  relayLiveDial,
  type LiveDial,
  type PlatformSocket,
  type RelayFetch,
  type RelayHttp,
} from "@studium-autopilot/bridge/relay";
import { RELAY_ORIGIN } from "@studium-autopilot/bridge/relay";

/** What of Node's fetch this uses. */
export type NodeFetch = (url: string, init: RequestInit) => Promise<Response>;

export function mainRelayHttp(fetch: NodeFetch): RelayHttp {
  const send: RelayFetch = async (url, init) => {
    const response = await fetch(url, {
      method: init.method,
      headers: { ...init.headers },
      credentials: init.credentials,
      redirect: init.redirect,
      signal: init.signal,
      ...(init.body !== undefined ? { body: init.body as NonNullable<BodyInit> } : {}),
    });
    return {
      status: response.status,
      url: response.url,
      headers: response.headers,
      body: response.body,
      arrayBuffer: () => response.arrayBuffer(),
    };
  };
  return relayHttp(RELAY_ORIGIN, send);
}

/** Node's WebSocket, which takes the upgrade's headers beside the address. */
export type NodeSocket = new (url: string, options: { headers: Readonly<Record<string, string>> }) => PlatformSocket;

/** The live channel from the main process, to the relay's one address; Node's socket follows no redirect and keeps no cookies. */
export const mainRelayDial = (Socket: NodeSocket): LiveDial =>
  relayLiveDial(RELAY_ORIGIN, (url, headers) => new Socket(url, { headers }));
