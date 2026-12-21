/**
 * Test support, imported only by tests: searching what a device stored, sent or logged for the relay's secrets (S, the space key;
 * T, a device token) in every form they could take there.
 */
import { base64url, fromBase64url } from "@studium-autopilot/connector/client";

/**
 * `bytes` as text a secret could leak in: hex, base64, base64url, the decimal list a typed array or an array of its numbers prints
 * as, the object `JSON.stringify` makes of a typed array, and the binary string (one character a byte, as `String.fromCharCode`
 * and latin1 decoding make it; `holdsBytes` for raw bytes).
 */
export function encodingsOf(bytes: Uint8Array): string[] {
  const url = base64url(bytes);
  const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
  const binary = Array.from(bytes, (byte) => String.fromCharCode(byte)).join("");
  return [
    hex,
    url,
    url.replace(/-/g, "+").replace(/_/g, "/"),
    Array.from(bytes).join(","),
    JSON.stringify({ ...bytes }).slice(1, -1),
    binary,
  ];
}

/**
 * Whether `text` holds any encoding of `secret`, or `secret` itself where it is text (a token). Spaces and line breaks don't hide
 * one (a list printed one number a line, hex in groups).
 */
export function holdsSecret(text: string, secret: Uint8Array | string): boolean {
  if (typeof secret === "string") return text.includes(secret) || text.replace(/\s+/g, "").includes(secret);
  const lower = text.toLowerCase();
  const dense = lower.replace(/\s+/g, "");
  return encodingsOf(secret).some(
    (encoded) => lower.includes(encoded.toLowerCase()) || dense.includes(encoded.toLowerCase()),
  );
}

/** Whether `bytes` hold `needle`'s bytes anywhere. */
export function holdsBytes(bytes: Uint8Array, needle: Uint8Array): boolean {
  outer: for (let at = 0; at + needle.length <= bytes.length; at++) {
    for (let i = 0; i < needle.length; i++) if (bytes[at + i] !== needle[i]) continue outer;
    return true;
  }
  return false;
}

/** A device token as the secrets to search for: the text that goes into `Authorization`, and its 32 bytes in every encoding. */
export function tokenSecrets(token: string): (string | Uint8Array)[] {
  const bytes = fromBase64url(token);
  return bytes ? [token, bytes] : [token];
}

const stringOf = (value: unknown): string => {
  try {
    return String(value);
  } catch {
    return "";
  }
};

/** The most entries read from one iterable: a log holds no endless one, and a generator that is would stop here. */
const MAX_ENTRIES = 10_000;

/** What iterating `value` gives (maps, sets, `Headers`, `URLSearchParams`, `FormData`); nothing for arrays, read by key. */
function entriesOf(value: object): unknown[] {
  if (Array.isArray(value) || typeof (value as Partial<Iterable<unknown>>)[Symbol.iterator] !== "function") return [];
  const entries: unknown[] = [];
  try {
    for (const entry of value as Iterable<unknown>) {
      if (entries.push(entry) >= MAX_ENTRIES) break;
    }
  } catch {
    // An iterator that throws gives what it gave before.
  }
  return entries;
}

/** The members a class keeps behind getters on its prototypes (a `Request`'s url and headers), each with its name. */
function gettersOf(value: object): [PropertyKey, unknown][] {
  const members: [PropertyKey, unknown][] = [];
  for (
    let proto = Object.getPrototypeOf(value) as object | null;
    proto && proto !== Object.prototype;
    proto = Object.getPrototypeOf(proto) as object | null
  ) {
    for (const key of Reflect.ownKeys(proto)) {
      if (!Object.getOwnPropertyDescriptor(proto, key)?.get) continue;
      try {
        members.push([key, Reflect.get(value, key)]);
      } catch {
        // A getter that refuses this object leaves nothing.
      }
    }
  }
  return members;
}

/**
 * A logged value as every text it could leave in a log: strings and numbers as they are; objects, arrays, maps and sets deep
 * (each key and value, and what `String` makes of them); what an object iterates over (`Headers`, `URLSearchParams`) and keeps
 * behind getters (a `Request`'s url and headers); typed arrays and buffers as their decimal bytes; errors with their message,
 * stack and `cause`. `String` and `JSON.stringify` alone leave an object as "[object Object]", bytes as `{"0":…}` and a cause out.
 */
export function logText(value: unknown, seen: Set<object> = new Set()): string {
  if (typeof value !== "object" || value === null) return stringOf(value);
  if (seen.has(value)) return "";
  seen.add(value);
  if (value instanceof ArrayBuffer) return logText(new Uint8Array(value), seen);
  if (ArrayBuffer.isView(value))
    return Array.from(new Uint8Array(value.buffer, value.byteOffset, value.byteLength)).join(",");
  const parts = [stringOf(value)];
  if (value instanceof Error) parts.push(value.message, value.stack ?? "", logText(value.cause, seen));
  for (const entry of entriesOf(value)) parts.push(logText(entry, seen));
  const members: [PropertyKey, unknown][] = [];
  for (const key of Reflect.ownKeys(value)) {
    try {
      members.push([key, (value as Record<PropertyKey, unknown>)[key]]);
    } catch {
      continue;
    }
  }
  for (const [key, member] of [...members, ...gettersOf(value)]) parts.push(stringOf(key), logText(member, seen));
  return parts.join("\n");
}
