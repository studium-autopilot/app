/**
 * Which client a token request names (RFC 6749 §2.3, RFC 7523 §3). Every client here is public, and `client_id` in the form names
 * it. A known client whose document declares `private_key_jwt` (ChatGPT's does) may send a JWT client assertion instead; its
 * subject, which must equal its issuer, is then the client id. The signature is not checked, and nothing else in the assertion
 * is read: PKCE and the redirect the client's own document lists bind a code to the client that asked for it, not a key.
 */
import { fromBase64url } from "../bytes";
import type { Platform } from "../crypto";
import { repeated, single, type Params } from "./params";

const ASSERTION_TYPE = "urn:ietf:params:oauth:client-assertion-type:jwt-bearer";
const MAX_ASSERTION = 8_192;

/** The client id an assertion names (`iss` and `sub` alike), or null when it can't be read. */
function assertedClient(platform: Platform, assertion: string): string | null {
  const parts = assertion.split(".");
  const payload = assertion.length <= MAX_ASSERTION && parts.length === 3 ? fromBase64url(parts[1] ?? "") : null;
  if (payload === null) return null;
  try {
    const claims: unknown = JSON.parse(platform.utf8Decode(payload));
    if (typeof claims !== "object" || claims === null) return null;
    const { iss, sub } = claims as Record<string, unknown>;
    return typeof sub === "string" && sub === iss ? sub : null;
  } catch {
    return null;
  }
}

/** The client a token request names, or null when it names none, two that differ, or `client_id` more than once. */
export function requestClient(platform: Platform, form: Params): string | null {
  // Twice is not "not named": an assertion would then stand alone for a client the form also names otherwise.
  if (repeated(form, "client_id")) return null;
  const named = single(form, "client_id");
  const assertion = single(form, "client_assertion");
  if (assertion === null || single(form, "client_assertion_type") !== ASSERTION_TYPE) return named;
  const asserted = assertedClient(platform, assertion);
  return named === null || named === asserted ? asserted : null;
}
