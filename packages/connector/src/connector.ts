/**
 * The whole server as one function from request to answer, so the Worker only adapts the platform and tests drive every route:
 * the two MCP endpoints, OAuth discovery, authorize (and its wait for the app's answer, and the app's link opened in a browser),
 * token, register and revoke, and the app's API. The rules each route keeps: docs/connector.md
 * authentication. Rows are created only through `/register` and `POST /v1/link` without a secret; those two are limited per
 * address (an IPv6 /64 counts as one), `/mcp` per grant (`limits.ts`), and new links stop at the caps in `linkApi.ts`.
 */
import { linkApi } from "./app/linkApi";
import { sweep, sweepExpired } from "./app/janitor";
import { grantAuthenticator } from "./access";
import type { ServerDeps } from "./deps";
import { jsonResponse, type HttpRequest, type HttpResponse } from "./http";
import { clientKey, createLimiter, type Limiter } from "./limits";
import { createMcpHandler, type LogEntry } from "./mcp/server";
import { APPROVAL_PATH } from "./client/approval";
import { authorize } from "./oauth/authorize";
import { approvalOpen, approvalWait } from "./oauth/approvalWait";
import { authorizationServer, protectedResource } from "./oauth/metadata";
import { register } from "./oauth/register";
import { revoke } from "./oauth/revoke";
import { token } from "./oauth/token";
import { OPEN } from "./open/tools";
import type { HourlyCounts, SweepCounts } from "./store";
import { PERSONAL } from "./tools/registry";

const MINUTE = 60_000;
/** Per grant: the prototype's limits, far above what a chat does. */
const PER_GRANT = [
  { windowMs: 5 * MINUTE, max: 300 },
  { windowMs: 24 * 60 * MINUTE, max: 5_000 },
];
/** The endpoints a failure is logged under; anything else is `other`, so the log never carries a client's path. */
const ENDPOINTS = [
  "/mcp",
  "/open/mcp",
  "/authorize",
  "/token",
  "/register",
  "/revoke",
  "/v1/link",
  "/v1/snapshot",
  "/v1/text",
  "/v1/cards",
  "/v1/files",
];
/** Per client address, for the routes that create rows: a student links one phone and registers a few clients. */
const PER_ADDRESS = [{ windowMs: 60 * MINUTE, max: 20 }];

export interface Connector {
  fetch(request: HttpRequest): Promise<HttpResponse>;
  /** The daily janitor. */
  sweep(): Promise<SweepCounts>;
  /** The hourly one: expired codes, and registered clients an hour old without a grant. */
  sweepExpired(): Promise<HourlyCounts>;
}

export function createConnector(deps: ServerDeps & { log?: (entry: LogEntry) => void }): Connector {
  const shared = {
    mensa: deps.mensa,
    central: deps.central,
    clock: deps.clock,
    version: deps.version,
    ...(deps.log ? { log: deps.log } : {}),
  };
  const personal = createMcpHandler({
    ...shared,
    ...PERSONAL,
    auth: grantAuthenticator(deps),
    limiter: createLimiter(PER_GRANT),
  });
  const open = createMcpHandler({ ...shared, auth: null, endpoint: () => OPEN });
  const creating: Limiter = createLimiter(PER_ADDRESS);

  const limited = (request: HttpRequest): HttpResponse | null => {
    const taken = creating.take(clientKey(request.address), deps.clock.now());
    return taken.ok
      ? null
      : jsonResponse(
          429,
          { error: "rate_limited", retry_after: taken.retryAfter },
          { "retry-after": `${taken.retryAfter}` },
        );
  };

  async function route(request: HttpRequest, path: string): Promise<HttpResponse> {
    switch (path) {
      case "/mcp":
        return personal(request);
      case "/open/mcp":
        return open(request);
      case "/.well-known/oauth-protected-resource":
      case "/.well-known/oauth-protected-resource/mcp":
        return protectedResource(request);
      case "/.well-known/oauth-authorization-server":
        return authorizationServer(request);
      case "/authorize":
        return authorize(deps, request);
      case "/authorize/wait":
        return approvalWait(deps, request);
      case "/token":
        return token(deps, request);
      case "/register":
        return (request.method === "POST" ? limited(request) : null) ?? register(deps, request);
      case "/revoke":
        return revoke(deps, request);
    }
    if (path.startsWith(APPROVAL_PATH)) return approvalOpen(deps, request, path.slice(APPROVAL_PATH.length));
    const creatingLink = request.method === "POST" && path === "/v1/link";
    return (
      (creatingLink ? limited(request) : null) ??
      (await linkApi(deps, request, path)) ??
      jsonResponse(404, { error: "not_found" })
    );
  }

  return {
    async fetch(request) {
      const path = /^[a-z]+:\/\/[^/?#]*([^?#]*)/i.exec(request.url)?.[1] || "/";
      try {
        return await route(request, path);
      } catch {
        // D1 refuses writes past the free plan's daily limit until 00:00 UTC: a clean answer clients retry, not a crash page.
        deps.alert?.({
          alert: "failed",
          endpoint: ENDPOINTS.find((known) => path === known || path.startsWith(`${known}/`)) ?? "other",
        });
        if (path === "/authorize" || path === "/authorize/wait" || path.startsWith(APPROVAL_PATH))
          return deps.renderPage({ kind: "error", reason: "internal" });
        return jsonResponse(503, { error: "temporarily_unavailable" }, { "retry-after": "3600" });
      }
    },
    sweep: () => sweep(deps.store, deps.clock),
    sweepExpired: () => sweepExpired(deps.store, deps.clock),
  };
}
