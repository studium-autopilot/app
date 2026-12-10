/**
 * URLs without `URL`: React Native's implementation is incomplete, and a WHATWG parser re-encodes queries, which would break
 * signed SAML redirects. These helpers split and resolve URLs byte-exactly and check hosts strictly.
 */
import { UniError } from "../errors";

export interface ParsedUrl {
  /** Lower case, without ":". */
  scheme: string;
  /** Host and port exactly as written. */
  authority: string;
  /** Lower case. */
  host: string;
  port: string;
  path: string;
  /** With the leading "?", or "". */
  query: string;
  /** With the leading "#", or "". */
  fragment: string;
}

const URL_PATTERN = /^([a-zA-Z][a-zA-Z0-9+.-]*):\/\/([^/?#]*)([^?#]*)(\?[^#]*)?(#[\s\S]*)?$/;
const AUTHORITY_PATTERN = /^([^:]*)(?::([0-9]*))?$/;
/** No user info, no percent signs, no backslashes, no whitespace: anything that lets two parsers see different hosts. */
const SAFE_AUTHORITY = /^[A-Za-z0-9.-]+(?::443)?$/;
const SCHEME_PREFIX = /^[a-zA-Z][a-zA-Z0-9+.-]*:/;

/** Strips C0 controls and spaces at both ends, as browsers do with Location values and actions. */
function trimControls(value: string): string {
  let start = 0;
  let end = value.length;
  while (start < end && value.charCodeAt(start) <= 0x20) start++;
  while (end > start && value.charCodeAt(end - 1) <= 0x20) end--;
  return value.slice(start, end);
}

export function parseUrl(url: string): ParsedUrl | null {
  const match = URL_PATTERN.exec(url);
  if (!match) return null;
  const authority = match[2] ?? "";
  const hostPort = AUTHORITY_PATTERN.exec(authority);
  return {
    scheme: (match[1] ?? "").toLowerCase(),
    authority,
    host: (hostPort ? (hostPort[1] ?? "") : authority).toLowerCase(),
    port: hostPort?.[2] ?? "",
    path: match[3] ?? "",
    query: match[4] ?? "",
    fragment: match[5] ?? "",
  };
}

export function hostOf(url: string): string {
  return parseUrl(url)?.host ?? "";
}

/** "https://host" (port kept as written), or "" for anything that isn't an absolute URL. */
export function originOf(url: string): string {
  const parsed = parseUrl(url);
  return parsed ? `${parsed.scheme}://${parsed.authority.toLowerCase()}` : "";
}

export function withoutFragment(url: string): string {
  const hash = url.indexOf("#");
  return hash < 0 ? url : url.slice(0, hash);
}

/** True for https on one of `hosts`, port empty or 443, and an authority that every URL parser reads the same way. */
export function isAllowedUrl(url: string, hosts: readonly string[]): boolean {
  const parsed = parseUrl(url);
  return (
    parsed !== null &&
    parsed.scheme === "https" &&
    SAFE_AUTHORITY.test(parsed.authority) &&
    hosts.includes(parsed.host)
  );
}

/** Throws `blocked-host` unless `isAllowedUrl`. */
export function assertAllowedUrl(url: string, hosts: readonly string[]): void {
  if (!isAllowedUrl(url, hosts)) throw new UniError("blocked-host", { host: hostOf(url) });
}

/** RFC 3986 5.2.4 on the path only; queries are never touched. */
function removeDotSegments(path: string): string {
  if (!path.includes(".")) return path;
  const input = path.split("/");
  const output: string[] = [];
  input.forEach((segment, index) => {
    const last = index === input.length - 1;
    if (segment === "." || segment === "..") {
      if (segment === ".." && output.length > 1) output.pop();
      if (last) output.push("");
      return;
    }
    output.push(segment);
  });
  return output.join("/");
}

/**
 * Resolves a Location header, form action or link against `base`. The reference's query and fragment stay byte-exact; an
 * absolute reference comes back unchanged. Returns null when `base` isn't absolute.
 */
export function resolveUrl(reference: string, base: string): string | null {
  const ref = trimControls(reference);
  if (SCHEME_PREFIX.test(ref)) return ref;
  const parsed = parseUrl(base);
  if (!parsed) return null;
  const root = `${parsed.scheme}://${parsed.authority}`;
  if (ref.startsWith("//")) return `${parsed.scheme}:${ref}`;
  if (ref === "") return root + parsed.path + parsed.query;
  if (ref.startsWith("#")) return root + parsed.path + parsed.query + ref;
  if (ref.startsWith("?")) return root + (parsed.path || "/") + ref;
  const cut = ref.search(/[?#]/);
  const refPath = cut < 0 ? ref : ref.slice(0, cut);
  const rest = cut < 0 ? "" : ref.slice(cut);
  const directory = parsed.path ? parsed.path.slice(0, parsed.path.lastIndexOf("/") + 1) : "/";
  return root + removeDotSegments(refPath.startsWith("/") ? refPath : directory + refPath) + rest;
}

/** Decoded value of the first query parameter `name` ("+" as space), or null. */
export function queryParam(url: string, name: string): string | null {
  const clean = withoutFragment(url);
  const start = clean.indexOf("?");
  if (start < 0) return null;
  for (const pair of clean.slice(start + 1).split("&")) {
    const eq = pair.indexOf("=");
    const key = eq < 0 ? pair : pair.slice(0, eq);
    if (key.toLowerCase() !== name.toLowerCase()) continue;
    const raw = (eq < 0 ? "" : pair.slice(eq + 1)).replace(/\+/g, " ");
    try {
      return decodeURIComponent(raw);
    } catch {
      return raw;
    }
  }
  return null;
}

/**
 * The URL as sent: fragment dropped, whitespace, control and non-ASCII characters percent-encoded (UTF-8), everything else,
 * including existing escapes, unchanged.
 */
export function toRequestUrl(url: string): string {
  let out = "";
  for (const character of withoutFragment(url)) {
    const code = character.codePointAt(0) ?? 0;
    if (code > 0x20 && code < 0x7f) {
      out += character;
      continue;
    }
    try {
      out += encodeURIComponent(character);
    } catch {
      out += "%EF%BF%BD"; // a lone surrogate
    }
  }
  return out;
}

/** Browser-style application/x-www-form-urlencoded (space as "+"). */
export type FormField = readonly [name: string, value: string];

function encodeFormComponent(value: string): string {
  return encodeURIComponent(value)
    .replace(/[!'()~]/g, (character) => `%${character.charCodeAt(0).toString(16).toUpperCase()}`)
    .replace(/%20/g, "+");
}

export function encodeForm(fields: readonly FormField[]): string {
  return fields.map(([name, value]) => `${encodeFormComponent(name)}=${encodeFormComponent(value)}`).join("&");
}
