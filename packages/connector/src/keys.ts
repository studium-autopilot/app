/**
 * The connector's keys and secrets (docs/connector.md). K, a link's 32-byte key, is made on the device and seals the
 * snapshot. The server keeps K only wrapped: under the pairing code and the pepper until the code is redeemed, under the
 * authorization code for its minute, then under each live access and refresh token of a grant. A wrapping key is HKDF-SHA256 of
 * the secret that opens it, with its purpose and owner as the info and the associated data, so a wrapped K can't be moved to
 * another purpose or grant. Secrets are stored only as hashes: SHA-256 of the 256-bit tokens, codes and upload credentials.
 * The same sealing, under the pepper, carries a pending sign-in in the consent page's form, so opening that page writes nothing,
 * and its request in the link the app opens to approve it (`oauth/approval.ts`).
 */
import { base64url, concatBytes, fromBase64url } from "./bytes";
import type { Platform } from "./crypto";

export const KEY_BYTES = 32;
const IV_BYTES = 12;
const TAG_BYTES = 16;
const SALT = "studium-autopilot connector v1";
/** 16 random bytes: grant, link and session ids. */
const ID = /^[A-Za-z0-9_-]{22}$/;
/** 32 random bytes: the secret half of a token. */
const SECRET = /^[A-Za-z0-9_-]{43}$/;

export type KeyPurpose = "pairing" | "approval" | "authorization" | "access" | "refresh";

/**
 * What the server seals for itself under the pepper: a pending sign-in (the page's form), its request (the app's link), and
 * Notion's code on its way through the browser to the app.
 */
type TextPurpose = "session" | "approval" | "notion";

async function wrappingKey(platform: Platform, secret: Uint8Array, info: Uint8Array): Promise<Uint8Array> {
  return platform.crypto.hkdfSha256(secret, platform.utf8Encode(SALT), info, KEY_BYTES);
}

/** `plain` sealed under a key derived from `secret`, for `purpose` of `owner`: base64url of IV, ciphertext and tag. */
async function seal(
  platform: Platform,
  secret: Uint8Array,
  purpose: string,
  owner: string,
  plain: Uint8Array,
): Promise<string> {
  const info = platform.utf8Encode(`${purpose}:${owner}`);
  const iv = platform.crypto.randomBytes(IV_BYTES);
  return base64url(
    concatBytes(iv, await platform.crypto.aesGcmEncrypt(await wrappingKey(platform, secret, info), iv, plain, info)),
  );
}

async function open(
  platform: Platform,
  secret: Uint8Array,
  purpose: string,
  owner: string,
  sealed: string,
): Promise<Uint8Array | null> {
  const bytes = fromBase64url(sealed);
  if (bytes === null || bytes.length <= IV_BYTES + TAG_BYTES) return null;
  const info = platform.utf8Encode(`${purpose}:${owner}`);
  return platform.crypto.aesGcmDecrypt(
    await wrappingKey(platform, secret, info),
    bytes.subarray(0, IV_BYTES),
    bytes.subarray(IV_BYTES),
    info,
  );
}

/** K sealed under a key derived from `secret`, for `purpose` of `owner`. */
export async function wrapKey(
  platform: Platform,
  secret: Uint8Array,
  purpose: KeyPurpose,
  owner: string,
  key: Uint8Array,
): Promise<string> {
  if (key.length !== KEY_BYTES) throw new Error(`A link key has ${KEY_BYTES} bytes.`);
  return seal(platform, secret, purpose, owner, key);
}

/** K, or null when `secret`, `purpose` or `owner` isn't the one it was wrapped for, or the bytes changed. */
export async function unwrapKey(
  platform: Platform,
  secret: Uint8Array,
  purpose: KeyPurpose,
  owner: string,
  wrapped: string,
): Promise<Uint8Array | null> {
  if (fromBase64url(wrapped)?.length !== IV_BYTES + KEY_BYTES + TAG_BYTES) return null;
  const key = await open(platform, secret, purpose, owner, wrapped);
  return key !== null && key.length === KEY_BYTES ? key : null;
}

/** A text only this server can read back: sealed under `secret` (the pepper) for `purpose` at `owner` (the server's origin). */
export const sealText = (
  platform: Platform,
  secret: Uint8Array,
  purpose: TextPurpose,
  owner: string,
  text: string,
): Promise<string> => seal(platform, secret, purpose, owner, platform.utf8Encode(text));

/** The text, or null when it wasn't sealed here for `purpose` at `owner`, or was changed. */
export async function openText(
  platform: Platform,
  secret: Uint8Array,
  purpose: TextPurpose,
  owner: string,
  sealed: string,
): Promise<string | null> {
  const plain = await open(platform, secret, purpose, owner, sealed);
  try {
    return plain === null ? null : platform.utf8Decode(plain);
  } catch {
    return null;
  }
}

export const randomId = (platform: Platform): string => base64url(platform.crypto.randomBytes(16));
export const randomSecret = (platform: Platform): string => base64url(platform.crypto.randomBytes(32));

/** What the store keeps of a high-entropy secret (token, code, credential): base64url SHA-256 of its text. */
export async function hashSecret(platform: Platform, secret: string): Promise<string> {
  return base64url(await platform.crypto.sha256(platform.utf8Encode(secret)));
}

/** `<owner>.<secret>`: the owner (grant or link id) finds the row, the secret proves it. */
export const newToken = (platform: Platform, owner: string): string => `${owner}.${randomSecret(platform)}`;

/** The owner of a well-formed token, else null; the token itself is the secret for hashing and unwrapping. */
export function tokenOwner(token: string): string | null {
  const dot = token.indexOf(".");
  if (dot < 0) return null;
  const owner = token.slice(0, dot);
  return ID.test(owner) && SECRET.test(token.slice(dot + 1)) ? owner : null;
}

export const isId = (value: unknown): value is string => typeof value === "string" && ID.test(value);
