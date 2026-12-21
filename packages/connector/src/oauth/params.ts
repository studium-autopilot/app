/**
 * OAuth's inputs: query strings and `application/x-www-form-urlencoded` bodies (RFC 6749 §3.1: a parameter sent twice is not
 * one value, so `single` gives null for it), the session cookie, and the server's own origin, issuer and MCP URL as the request
 * names them. Read without `URL`, so the package runs anywhere.
 */
import { parseUrl } from "@studium-autopilot/uni";
import type { HttpRequest } from "../http";

export type Params = ReadonlyMap<string, readonly string[]>;

const decode = (text: string): string | null => {
  try {
    return decodeURIComponent(text.replace(/\+/g, " "));
  } catch {
    return null;
  }
};

/** Null when a part isn't valid percent-encoded UTF-8. */
export function parseParams(text: string): Params | null {
  const params = new Map<string, string[]>();
  for (const part of text.split("&")) {
    if (part === "") continue;
    const eq = part.indexOf("=");
    const name = decode(eq < 0 ? part : part.slice(0, eq));
    const value = decode(eq < 0 ? "" : part.slice(eq + 1));
    if (name === null || value === null) return null;
    params.set(name, [...(params.get(name) ?? []), value]);
  }
  return params;
}

/** Whether a parameter came more than once: that is no value, and no absence either (RFC 6749 §3.1). */
export const repeated = (params: Params, name: string): boolean => (params.get(name)?.length ?? 0) > 1;

/** The value of a parameter sent exactly once, else null. */
export function single(params: Params, name: string): string | null {
  const values = params.get(name);
  return values?.length === 1 ? (values[0] as string) : null;
}

export function queryOf(request: HttpRequest): Params | null {
  const query = parseUrl(request.url)?.query ?? "";
  return parseParams(query.startsWith("?") ? query.slice(1) : query);
}

/** A form body, or null when it isn't one. */
export function formOf(request: HttpRequest): Params | null {
  const type = request.header("content-type") ?? "";
  return /^application\/x-www-form-urlencoded\b/i.test(type) ? parseParams(request.body) : null;
}

export function cookie(request: HttpRequest, name: string): string | null {
  for (const part of (request.header("cookie") ?? "").split(";")) {
    const eq = part.indexOf("=");
    if (eq > 0 && part.slice(0, eq).trim() === name) return part.slice(eq + 1).trim();
  }
  return null;
}

/** The server as clients address it: issuer (origin) and the MCP URL tokens are for, scheme and host in lower case. */
export function serverOf(request: HttpRequest): { issuer: string; resource: string } {
  const parsed = parseUrl(request.url);
  const issuer = parsed ? `${parsed.scheme}://${parsed.authority.toLowerCase()}` : "";
  return { issuer, resource: `${issuer}/mcp` };
}

/** A `resource` parameter names this MCP URL: scheme and host in any case, the path exactly. */
export function sameResource(value: string, resource: string): boolean {
  const parsed = parseUrl(value);
  return (
    parsed !== null &&
    parsed.query === "" &&
    parsed.fragment === "" &&
    `${parsed.scheme}://${parsed.authority.toLowerCase()}${parsed.path}` === resource
  );
}

/** `uri` with `values` appended to its query. */
export function withQuery(uri: string, values: Readonly<Record<string, string | null>>): string {
  const pairs = Object.entries(values)
    .filter((entry): entry is [string, string] => entry[1] !== null)
    .map(([name, value]) => `${encodeURIComponent(name)}=${encodeURIComponent(value)}`);
  return `${uri}${uri.includes("?") ? "&" : "?"}${pairs.join("&")}`;
}
