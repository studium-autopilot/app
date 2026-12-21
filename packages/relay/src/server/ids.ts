/**
 * The server's ids and secrets as text. A space id and a slot are 16 random bytes as base64url (22 characters inside
 * `[A-Za-z0-9_-]`, so `isRelayId` holds for every one); a device token T is 32 random bytes as base64url, made on the device and
 * kept here only as SHA-256 of `<space>.<slot>.<T>`.
 */
import { base64url, fromBase64url } from "@studium-autopilot/connector/client";
import type { Platform } from "@studium-autopilot/connector";

export const newId = (platform: Platform): string => base64url(platform.crypto.randomBytes(16));

const TOKEN = /^[A-Za-z0-9_-]{43}$/;
export const isToken = (value: unknown): value is string =>
  typeof value === "string" && TOKEN.test(value) && fromBase64url(value)?.length === 32;

/** A join's lookup: base64url of 32 bytes (`joinLookup`). */
export const isLookup = isToken;

export const tokenHash = async (platform: Platform, space: string, slot: string, token: string): Promise<string> =>
  base64url(await platform.crypto.sha256(platform.utf8Encode(`${space}.${slot}.${token}`)));

/** Equal strings, compared without an early exit, so the time doesn't say where a guess went wrong. */
export function sameText(a: string, b: string): boolean {
  let difference = a.length ^ b.length;
  for (let i = 0; i < Math.max(a.length, b.length); i++) difference |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0);
  return difference === 0;
}
