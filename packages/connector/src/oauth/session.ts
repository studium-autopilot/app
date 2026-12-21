/**
 * A sign-in between the consent page and the code, kept by the browser rather than the database. `GET /authorize` seals it under
 * the pepper into the page's form and sets a random nonce, sealed in with it, as the `__Host-` cookie; `POST /authorize` opens the
 * form's seal and checks the cookie against it. So the sign-in works only in the browser that opened the page, and nothing is
 * written until a code is right: opening the page costs no D1 write (docs/connector.md › Limits). Without a row there is no
 * count of wrong codes, and none is needed: a code has 50 bits, lives 10 minutes and is used once. The wait for an approval in the
 * app (`approvalWait.ts`) carries the seal in its address and checks the same cookie.
 */
import type { Platform } from "../crypto";
import { openText, sealText } from "../keys";
import type { ClientInfo } from "../store";

/** Far above any real seal (a 2,000-character redirect and a 500-character state make about 4 KB). */
const MAX_SEALED = 16_384;

export interface AuthorizeSession {
  client: ClientInfo;
  redirectUri: string;
  state: string | null;
  challenge: string;
  resource: string;
  scope: string;
  /** The cookie's value. */
  nonce: string;
  expiresAt: number;
  /**
   * The request the app may approve instead of a code: its token (`approval.ts`), which the page links to and which holds the
   * request's random id. Absent for a client the student may not approve in the app (a registered one).
   */
  approval?: string;
}

/** The session sealed for the form; it opens only on this server (`issuer`). */
export const sealSession = (
  platform: Platform,
  pepper: Uint8Array,
  issuer: string,
  session: AuthorizeSession,
): Promise<string> => sealText(platform, pepper, "session", issuer, JSON.stringify(session));

/** The session, or null when the seal isn't this server's, was changed, or ran out. */
export async function openSession(
  platform: Platform,
  pepper: Uint8Array,
  issuer: string,
  sealed: string,
  now: number,
): Promise<AuthorizeSession | null> {
  if (sealed.length > MAX_SEALED) return null;
  const text = await openText(platform, pepper, "session", issuer, sealed);
  if (text === null) return null;
  const session = JSON.parse(text) as AuthorizeSession;
  return session.expiresAt > now ? session : null;
}
