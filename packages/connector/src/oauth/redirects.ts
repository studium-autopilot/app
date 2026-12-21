/**
 * Redirect URIs. A client names its own in its metadata document (CIMD) or at registration (DCR), and a request must name one of
 * them byte for byte, with one exception from RFC 8252 §7.3: a loopback redirect (`http://127.0.0.1`, `http://[::1]`,
 * `http://localhost`) matches on any port, since a program on the student's computer listens wherever a port is free. A
 * registered redirect is HTTPS or loopback, never a custom scheme, never with a fragment or user info.
 */
import { parseUrl, type ParsedUrl } from "@studium-autopilot/uni";

const LOOPBACK_HOSTS = new Set(["127.0.0.1", "[::1]", "localhost"]);
const MAX_LENGTH = 2_000;
/** What a URL may carry before every parser reads it the same: no spaces, quotes, angle brackets, backslashes or controls. */
const SAFE = /^[\x21-\x7e]+$/;
const UNSAFE = /["<>\\^`{|}]/;
/** A DNS name or bracketed IPv6, and a port: nothing that could end a header value or a CSP source. */
const AUTHORITY = /^(?:[a-z0-9.-]+|\[[0-9a-f:.]+\])(?::[0-9]{1,5})?$/i;
/** A DNS name of whole labels: no empty one (`.`, `a..b`, a leading or trailing dot), none starting or ending with `-`. */
const DNS_NAME = /^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)*$/i;

/** No port, or one from 1 to 65535 written without leading zeros: `:0`, `:65536` and `:080` are read differently by parsers. */
const goodPort = (port: string) => port === "" || (/^[1-9][0-9]{0,4}$/.test(port) && Number(port) <= 65_535);

/** The host of an authority, IPv6 in brackets kept whole. */
function hostOf(parsed: ParsedUrl): string {
  const bracket = /^\[[0-9a-fA-F:.]+\]/.exec(parsed.authority);
  return bracket ? bracket[0].toLowerCase() : parsed.host;
}

function portOf(parsed: ParsedUrl): string {
  const bracket = /^\[[0-9a-fA-F:.]+\](?::([0-9]*))?$/.exec(parsed.authority);
  return bracket ? (bracket[1] ?? "") : parsed.port;
}

export type RedirectKind = "web" | "loopback";

/** The kind of a redirect a client may register, or null when it may not. */
export function redirectKind(uri: string): RedirectKind | null {
  if (uri.length > MAX_LENGTH || !SAFE.test(uri) || UNSAFE.test(uri)) return null;
  const parsed = parseUrl(uri);
  if (!parsed || parsed.fragment !== "" || !AUTHORITY.test(parsed.authority)) return null;
  const host = hostOf(parsed);
  // A `:` with no port after it reads as no port to some parsers and as an error to others.
  if (parsed.authority.endsWith(":") || !goodPort(portOf(parsed))) return null;
  if (parsed.scheme === "http" && LOOPBACK_HOSTS.has(host)) return "loopback";
  if (parsed.scheme !== "https" || LOOPBACK_HOSTS.has(host) || (!host.startsWith("[") && !DNS_NAME.test(host)))
    return null;
  return "web";
}

/** True when `requested` is one of `registered`: the same bytes, or the same loopback redirect on another port. */
export function redirectMatches(registered: readonly string[], requested: string): boolean {
  if (registered.includes(requested)) return true;
  if (redirectKind(requested) !== "loopback") return false;
  const asked = parseUrl(requested);
  if (!asked) return false;
  return registered.some((uri) => {
    const known = parseUrl(uri);
    return (
      known !== null &&
      redirectKind(uri) === "loopback" &&
      hostOf(known) === hostOf(asked) &&
      known.path === asked.path &&
      known.query === asked.query
    );
  });
}

/** The host a redirect leads to, for the consent page. */
export function redirectHost(uri: string): string {
  const parsed = parseUrl(uri);
  return parsed ? hostOf(parsed) : "";
}

/** "https://host[:port]" of a redirect, for the consent page's form-action. */
export function redirectOrigin(uri: string): string {
  const parsed = parseUrl(uri);
  return parsed ? `${parsed.scheme}://${parsed.authority.toLowerCase()}` : "";
}
