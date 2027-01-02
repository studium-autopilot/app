/**
 * The transport's cookies (RFC 6265, the parts ILIAS, the IdP and Alma use): host-only and domain cookies, paths, Max-Age and
 * Expires, Secure, deletion by expiry. Only https: a cookie from or to any other scheme is neither kept nor sent, so a downgraded
 * hop can't read a session; the one exception is plain http to the loopback address (the tools' local test servers), which never
 * leaves the machine and still never gets a `Secure` cookie. A domain cookie (`Domain=uni-tuebingen.de`) reaches only the hosts of the services its host belongs to
 * (`SERVICE_HOSTS`): the IdP's goes to ILIAS, never to Alma or the website, and clearing one service never clears another's.
 * The jar itself is memory: foreground and background runs of one process share it. Only ILIAS's own cookies outlive the process,
 * in the device's secret store (`keptSession.ts`); the IdP's and Alma's never leave memory.
 */
import { SERVICE_HOSTS } from "../config";
import { parseUrl } from "./url";

interface Cookie {
  name: string;
  value: string;
  domain: string;
  hostOnly: boolean;
  path: string;
  expiresAt: number | null;
  secure: boolean;
  /** The hosts a domain cookie may reach: those of every service its host belongs to (just its host when it belongs to none). */
  reach: readonly string[];
}

/** A cookie only its own host gets, as it is kept across starts. */
export type HostCookie = Pick<Cookie, "name" | "value" | "path" | "expiresAt" | "secure">;

export interface CookieJar {
  /**
   * Stores the cookies of one response (also of a redirect). `setCookies` are the single Set-Cookie header values; `sentAt` is
   * the jar's `clears` when the exchange began: an answer in one from before the host's cookies were cleared, also to a redirect
   * sent after that, must not bring a session back.
   */
  store(url: string, setCookies: readonly string[], now: number, sentAt?: number): void;
  /** How often cookies were cleared, of whatever host. */
  clears(): number;
  /** The live cookies that only `host` gets. */
  cookiesOf(host: string, now: number): HostCookie[];
  /** Puts back what `cookiesOf(host)` gave. */
  restore(host: string, cookies: readonly HostCookie[]): void;
  /** The `Cookie` header for a request to `url`, or null. */
  header(url: string, now: number): string | null;
  /** Forgets every cookie that would be sent to one of these hosts. */
  clear(hosts: readonly string[]): void;
}

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];

/** "Wed, 21 Oct 2026 07:28:00 GMT" (also with dashes) → instant; null when unreadable. Parsed by hand: Hermes' Date.parse varies. */
export function parseCookieDate(text: string): number | null {
  const match = /(\d{1,2})[\s-]+([A-Za-z]{3})[a-z]*[\s-]+(\d{2,4})\s+(\d{1,2}):(\d{2}):(\d{2})/.exec(text);
  if (!match) return null;
  const month = MONTHS.indexOf((match[2] ?? "").toLowerCase());
  if (month < 0) return null;
  let year = Number(match[3]);
  if (year < 100) year += year < 70 ? 2000 : 1900;
  return Date.UTC(year, month, Number(match[1]), Number(match[4]), Number(match[5]), Number(match[6]));
}

/** iOS joins several Set-Cookie headers with ", "; split there, but not inside an Expires date ("Wed, 21 Oct …"). */
export function splitSetCookie(combined: string): string[] {
  return combined
    .split(/,(?=\s*[^;,=\s]+=)/)
    .map((part) => part.trim())
    .filter((part) => part !== "");
}

const LOOPBACK = new Set(["127.0.0.1", "localhost"]);

/** The host of an https URL (or http to the loopback address), or "" for anything else: no cookie goes to or comes from it. */
function cookieHostOf(url: string): { host: string; https: boolean } {
  const parsed = parseUrl(url);
  if (!parsed || !parsed.host) return { host: "", https: false };
  if (parsed.scheme === "https") return { host: parsed.host, https: true };
  return { host: parsed.scheme === "http" && LOOPBACK.has(parsed.host) ? parsed.host : "", https: false };
}

function reachOf(host: string): readonly string[] {
  const hosts = Object.values(SERVICE_HOSTS)
    .filter((list) => list.includes(host))
    .flat();
  return hosts.length ? Array.from(new Set(hosts)) : [host];
}

function pathOf(url: string): string {
  const match = /^https?:\/\/[^/?#]+([^?#]*)/i.exec(url);
  const path = match?.[1] || "/";
  return path.startsWith("/") ? path : "/";
}

function defaultPath(url: string): string {
  const path = pathOf(url);
  const slash = path.lastIndexOf("/");
  return slash <= 0 ? "/" : path.slice(0, slash);
}

const domainMatches = (host: string, domain: string) => host === domain || host.endsWith(`.${domain}`);
const pathMatches = (requestPath: string, cookiePath: string) =>
  requestPath === cookiePath ||
  (requestPath.startsWith(cookiePath) && (cookiePath.endsWith("/") || requestPath.charAt(cookiePath.length) === "/"));

function parse(url: string, line: string, now: number): Cookie | null {
  const [pair = "", ...attributes] = line.split(";");
  const equals = pair.indexOf("=");
  if (equals <= 0) return null;
  const { host, https } = cookieHostOf(url);
  if (!host) return null;
  const cookie: Cookie = {
    name: pair.slice(0, equals).trim(),
    value: pair.slice(equals + 1).trim(),
    domain: host,
    hostOnly: true,
    path: defaultPath(url),
    expiresAt: null,
    secure: false,
    reach: [host],
  };
  let maxAge: number | null = null;
  for (const attribute of attributes) {
    const at = attribute.indexOf("=");
    const key = (at < 0 ? attribute : attribute.slice(0, at)).trim().toLowerCase();
    const value = at < 0 ? "" : attribute.slice(at + 1).trim();
    if (key === "domain" && value) {
      const domain = value.replace(/^\./, "").toLowerCase();
      // A domain cookie only for the host's own domain, and never for a bare top-level label.
      if (!domainMatches(host, domain) || !domain.includes(".")) return null;
      cookie.domain = domain;
      cookie.hostOnly = false;
      cookie.reach = reachOf(host);
    } else if (key === "secure") {
      // A Secure cookie only from a secure answer (RFC 6265bis 5.6).
      if (!https) return null;
      cookie.secure = true;
    } else if (key === "path" && value.startsWith("/")) cookie.path = value;
    else if (key === "max-age" && /^-?\d+$/.test(value)) maxAge = Number(value);
    else if (key === "expires") cookie.expiresAt = parseCookieDate(value) ?? cookie.expiresAt;
  }
  if (maxAge !== null) cookie.expiresAt = now + maxAge * 1000;
  return cookie;
}

export function createCookieJar(): CookieJar {
  const cookies = new Map<string, Cookie>();
  let clears = 0;
  /** Which of the clears was a host's last. */
  const cleared = new Map<string, number>();
  const keyOf = (c: Cookie) => `${c.domain}|${c.path}|${c.name}`;
  const live = (c: Cookie, now: number) => c.expiresAt === null || c.expiresAt > now;
  const reaches = (c: Cookie, host: string) =>
    host !== "" && (c.hostOnly ? c.domain === host : domainMatches(host, c.domain) && c.reach.includes(host));

  return {
    store(url, setCookies, now, sentAt) {
      if (sentAt !== undefined && (cleared.get(cookieHostOf(url).host) ?? 0) > sentAt) return;
      for (const line of setCookies) {
        const cookie = parse(url, line, now);
        if (!cookie) continue;
        if (live(cookie, now)) cookies.set(keyOf(cookie), cookie);
        else cookies.delete(keyOf(cookie));
      }
    },
    clears: () => clears,
    cookiesOf: (host, now) =>
      [...cookies.values()]
        .filter((c) => c.hostOnly && c.domain === host && live(c, now))
        .map(({ name, value, path, expiresAt, secure }) => ({ name, value, path, expiresAt, secure })),
    restore(host, kept) {
      for (const { name, value, path, expiresAt, secure } of kept) {
        const cookie = { name, value, path, expiresAt, secure, domain: host, hostOnly: true, reach: [host] };
        cookies.set(keyOf(cookie), cookie);
      }
    },
    header(url, now) {
      const { host, https } = cookieHostOf(url);
      if (!host) return null;
      const path = pathOf(url);
      const matching = [...cookies.values()].filter(
        (c) => live(c, now) && (https || !c.secure) && reaches(c, host) && pathMatches(path, c.path),
      );
      // Longer paths first, as browsers send them.
      matching.sort((a, b) => b.path.length - a.path.length);
      return matching.length ? matching.map((c) => `${c.name}=${c.value}`).join("; ") : null;
    },
    clear(hosts) {
      clears++;
      for (const host of hosts) cleared.set(host.toLowerCase(), clears);
      for (const [key, cookie] of cookies) {
        if (hosts.some((host) => reaches(cookie, host.toLowerCase()))) cookies.delete(key);
      }
    },
  };
}
