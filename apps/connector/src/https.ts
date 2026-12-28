/**
 * One address, HTTPS only (docs/connector.md). Cloudflare hands a Custom Domain's Worker plain HTTP on port 80 and
 * its other HTTP ports (8080, 8880, …) and HTTPS on its other HTTPS ports (8443, 2053, …) too, and the connector builds its
 * issuer and every URL from the address a request came to: each of those was a connector of its own (22.11.2026). So was the
 * domain's fully qualified form with a trailing dot, `mcp.studium-autopilot.de.`, which Cloudflare routes to the Worker as well
 * and which the URL parser keeps as another host. So the Worker serves a request only when it came over HTTPS to the default
 * port and its host is the canonical one: lowercase (the URL parser makes it so) and without the trailing dot. Any other one
 * gets its answer here, before its body is read or D1 is asked anything, and that answer names only the canonical host:
 * - GET or HEAD without credentials: 301 to the same path and query on `https://<host>`. Its query holds only what the client
 *   put there; for `/authorize` that is the client, its redirect, the PKCE challenge and `state`, none a secret of the student
 *   or the connector (codes go back only through the client's redirect, the pairing code only in the HTTPS page's POST). Whoever
 *   could read the request has read all of it, so the Location repeats nothing new, and the student lands on the HTTPS page.
 * - Anything else: 403 `https_required`. A body (codes, tokens, a snapshot) or a credential sent in the clear is already out;
 *   a redirect would let the client go on sending it, a refusal makes it fail until its URL is fixed.
 * Every answer over HTTPS carries HSTS (`HSTS`), none over plain HTTP: browsers ignore it there (RFC 6797 §8.1). Plain HTTP to a
 * loopback host is `wrangler dev` (the dry run, the e2e, tests): served as it comes, without HSTS. Cloudflare routes no other
 * host than the custom domain, in those two spellings, to this Worker (22.11.2026: a foreign host, a name below it and
 * loopback names are refused at its edge).
 */

/**
 * A year. `includeSubDomains` reaches only names below the host that sends it (RFC 6797 §6.1.2), `*.mcp.studium-autopilot.de`, where
 * nothing is served, never `studium-autopilot.de` or its other names. No `preload`.
 */
export const HSTS = "max-age=31536000; includeSubDomains";
const TLS: ReadonlySet<string> = new Set(["https", "wss"]);
const LOOPBACK = new Set(["127.0.0.1", "localhost", "[::1]"]);

export type Gate = { kind: "serve"; hsts: boolean } | { kind: "answered"; response: Response };

/**
 * Whether the visitor came over TLS: the URL's scheme, and where Cloudflare's headers are there, they must agree. Cloudflare
 * sets `X-Forwarded-Proto` to the visitor's protocol, overwriting a client's own, and `CF-Visitor` to `{"scheme":…}`. A header
 * can only make a request count as plain, never a plain one as HTTPS. A WebSocket's upgrade (the relay's live line) may name its
 * protocol `wss`, which is TLS as well.
 */
function overTls(request: Request, url: URL): boolean {
  if (url.protocol !== "https:") return false;
  const forwarded = request.headers.get("x-forwarded-proto");
  if (forwarded !== null && !TLS.has(forwarded.trim().toLowerCase())) return false;
  const visitor = request.headers.get("cf-visitor");
  return visitor === null || TLS.has(visitorScheme(visitor) ?? "");
}

function visitorScheme(header: string): string | null {
  try {
    const parsed: unknown = JSON.parse(header);
    return typeof parsed === "object" && parsed !== null && "scheme" in parsed && typeof parsed.scheme === "string"
      ? parsed.scheme.toLowerCase()
      : null;
  } catch {
    return null;
  }
}

/**
 * The host a request is served under: its own without the trailing dots of a fully qualified name. A name of dots only stays
 * as it is: emptied, it would make the Location `https:///<path>`, which a browser reads as a host taken from the path.
 */
const canonicalHost = (hostname: string): string => hostname.replace(/(?<=[^.])\.+$/, "");

/** Serve `request` (with HSTS or not), or the answer that ends it: nothing of its body is read. */
export function httpsGate(request: Request): Gate {
  const url = new URL(request.url);
  if (url.protocol === "http:" && LOOPBACK.has(url.hostname)) return { kind: "serve", hsts: false };
  const tls = overTls(request, url);
  const host = canonicalHost(url.hostname);
  const elsewhere = url.protocol === "http:" || url.port !== "" || url.hostname !== host;
  if (tls && !elsewhere) return { kind: "serve", hsts: true };
  const headers: Record<string, string> = tls ? { "strict-transport-security": HSTS } : {};
  const canonical = `https://${host}`;
  const readOnly = request.method === "GET" || request.method === "HEAD";
  // The canonical https URL that a header calls plain would redirect to itself: refused instead.
  if (readOnly && elsewhere && request.headers.get("authorization") === null) {
    return {
      kind: "answered",
      response: new Response(null, {
        status: 301,
        headers: { ...headers, location: `${canonical}${url.pathname}${url.search}` },
      }),
    };
  }
  const body = request.method === "HEAD" ? null : JSON.stringify({ error: "https_required", origin: canonical });
  return {
    kind: "answered",
    response: new Response(body, {
      status: 403,
      headers: { ...headers, "content-type": "application/json", "cache-control": "no-store" },
    }),
  };
}

/** `response` with HSTS added; a WebSocket's 101 as it is: a copy would lose the socket. */
export function withHsts(response: Response): Response {
  if (response.status === 101) return response;
  const secured = new Response(response.body, response);
  secured.headers.set("strict-transport-security", HSTS);
  return secured;
}
