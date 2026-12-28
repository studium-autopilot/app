/**
 * Notion's code on its way through the student's browser to the app: sealed under a key only this Worker has, good for a quarter
 * of an hour, and bound to the challenge the app started with. The server keeps nothing between the two requests, and whoever
 * catches the link has neither the code nor the app's verifier.
 */
import { isSecret, SIGN_IN_MS } from "@studium-autopilot/notion";
import { fromBase64url, toBase64url } from "../base64";

const encoder = new TextEncoder();
const IV_BYTES = 12;

async function keyOf(pepper: Uint8Array): Promise<CryptoKey> {
  const base = await crypto.subtle.importKey("raw", pepper as Uint8Array<ArrayBuffer>, "HKDF", false, ["deriveKey"]);
  return crypto.subtle.deriveKey(
    { name: "HKDF", hash: "SHA-256", salt: new Uint8Array(), info: encoder.encode("notion-ticket-v1") },
    base,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"],
  );
}

export async function sealTicket(pepper: Uint8Array, code: string, challenge: string, now: number): Promise<string> {
  const iv = crypto.getRandomValues(new Uint8Array(IV_BYTES));
  const sealed = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv, additionalData: encoder.encode(challenge) },
    await keyOf(pepper),
    encoder.encode(JSON.stringify({ code, until: now + SIGN_IN_MS })),
  );
  const ticket = new Uint8Array(IV_BYTES + sealed.byteLength);
  ticket.set(iv);
  ticket.set(new Uint8Array(sealed), IV_BYTES);
  return toBase64url(ticket);
}

/** The code, for the verifier whose hash the sign-in started with; null for anything else, or too late. */
export async function openTicket(
  pepper: Uint8Array,
  ticket: string,
  verifier: string,
  now: number,
): Promise<string | null> {
  if (!isSecret(verifier)) return null;
  try {
    const challenge = toBase64url(new Uint8Array(await crypto.subtle.digest("SHA-256", encoder.encode(verifier))));
    const bytes = fromBase64url(ticket);
    const opened = await crypto.subtle.decrypt(
      { name: "AES-GCM", iv: bytes.slice(0, IV_BYTES), additionalData: encoder.encode(challenge) },
      await keyOf(pepper),
      bytes.slice(IV_BYTES),
    );
    const { code, until } = JSON.parse(new TextDecoder().decode(opened)) as { code: string; until: number };
    return now <= until ? code : null;
  } catch {
    return null;
  }
}
