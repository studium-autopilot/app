/**
 * HTTP to the AI connector from the main process (docs/desktop.md): the phones' `connectorHttp` (only `/v1/`, no cookies, no
 * redirect followed, an answer from another address counts as none, 20 s at most) over Node's fetch. The address is the app's one
 * connector origin, written in here: the page names a path, never a host. The sync relay lives below the same `/v1/`; its requests
 * are the main process's own (`relay/http.ts`), so the page can't send one here. Nothing logs or keeps a header or a body.
 */
import { CONNECTOR_ORIGIN, connectorHttp } from "@studium-autopilot/bridge/connector";
import { bodyWithin } from "@studium-autopilot/bridge/relay";
import type { DesktopConnector } from "@studium-autopilot/bridge";
import {
  CARDS_HEADER,
  DECK_DELETES_HEADER,
  DECKS_HEADER,
  MAX_TEXT_PACK_BYTES,
  PLAN_HEADER,
} from "@studium-autopilot/connector/client";
import type { NodeFetch } from "./relay/http";

/** What the connector's client sets (`createLinkClient`). */
export const CONNECTOR_HEADERS = [
  "authorization",
  "content-type",
  DECKS_HEADER,
  PLAN_HEADER,
  DECK_DELETES_HEADER,
  CARDS_HEADER,
] as const;

/** The largest body the app sends: the documents' text. */
export const MAX_CONNECTOR_BYTES = MAX_TEXT_PACK_BYTES;
/** A change with cards, the largest answer, is about 22 KB. */
const MAX_ANSWER_BYTES = 256 * 1024;

/** Plain segments only, so no parser reads another path than the one checked here. */
const PATH = /^\/v1\/(?!sync(?:\/|$))[a-z0-9_-]+(?:\/[a-z0-9_-]+)*$/i;
export const isConnectorPath = (path: string): boolean => PATH.test(path);

export function mainConnectorHttp(fetch: NodeFetch): DesktopConnector["send"] {
  const http = connectorHttp(CONNECTOR_ORIGIN, async (url, { body, headers, ...init }) => {
    const response = await fetch(url, {
      ...init,
      headers: { ...headers },
      ...(body !== undefined ? { body: body as NonNullable<BodyInit> } : {}),
    });
    return {
      status: response.status,
      url: response.url,
      headers: response.headers,
      text: async () => {
        const bytes = await bodyWithin(response, MAX_ANSWER_BYTES);
        if (bytes === null) throw new Error("answer too large");
        return new TextDecoder().decode(bytes);
      },
    };
  });
  return async ({ path, ...request }) =>
    isConnectorPath(path) ? http({ ...request, url: `${CONNECTOR_ORIGIN}${path}` }) : null;
}
