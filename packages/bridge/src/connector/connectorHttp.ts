/**
 * HTTP to the AI connector (`AppHttp`): only `https://mcp.studium-autopilot.de/v1/…`, without cookies, without following a redirect,
 * 20 s at most. A request to any other address is never sent, and an answer from another one counts as none: the upload secret
 * goes only to the connector's own HTTPS address (docs/connector.md). The device passes expo/fetch (NSURLSession), the Windows
 * app's main process Node's (`apps/desktop/src/main/connectorHttp.ts`).
 */
import type { AppHttp } from "@studium-autopilot/connector/client";
import { untilAborted } from "./abortable";

/** The connector's only address (docs/connector.md). */
export const CONNECTOR_ORIGIN = "https://mcp.studium-autopilot.de";

const TIMEOUT_MS = 20_000;

/** What of `fetch` this uses; the global one and expo/fetch both fit. */
export type ConnectorFetch = (
  url: string,
  init: {
    method: string;
    headers: Readonly<Record<string, string>>;
    body?: Uint8Array | string;
    credentials: "omit";
    redirect: "error";
    signal: AbortSignal;
  },
) => Promise<{ status: number; url: string; headers: { get(name: string): string | null }; text(): Promise<string> }>;

/**
 * The URL as it goes out when it is below `origin`'s `/v1/` once parsed, else null. Parsed, not compared as text: `/v1/../mcp`,
 * `/v1/%2e%2e/mcp` and `\` stand for other paths once a URL parser (the system's) has read them.
 */
function allowedUrl(url: string, origin: string): string | null {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return null;
  }
  if (parsed.protocol !== "https:" || parsed.origin !== origin || parsed.username || parsed.password) return null;
  return parsed.pathname.startsWith("/v1/") ? parsed.href : null;
}

export function connectorHttp(origin: string, send: ConnectorFetch): AppHttp {
  return async ({ method, url, headers, body }) => {
    const target = allowedUrl(url, origin);
    if (target === null) return null;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
    try {
      const response = await send(target, {
        method,
        headers,
        ...(body !== undefined ? { body } : {}),
        credentials: "omit",
        redirect: "error",
        signal: controller.signal,
      });
      if (response.url && allowedUrl(response.url, origin) === null) return null;
      const retry = Number(response.headers.get("retry-after"));
      const text = await untilAborted(response.text(), controller.signal);
      return { status: response.status, body: text, retryAfter: Number.isFinite(retry) && retry > 0 ? retry : null };
    } catch {
      return null;
    } finally {
      clearTimeout(timer);
    }
  };
}
