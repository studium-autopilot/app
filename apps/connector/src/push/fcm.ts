/**
 * FCM (docs/connector.md › Files › Push): a high-priority data message, which Android delivers to the app's
 * `onMessageReceived` at once even in Doze, carrying the request's id and the assistant's name and nothing else (no notification
 * part, no title: the app shows the prompt itself). FCM's
 * HTTP v1 API takes an OAuth access token of the Firebase project's service account (`FCM_SERVICE_ACCOUNT`, its JSON key file):
 * an RS256 JWT exchanged at Google's token endpoint, kept per isolate until five minutes before it runs out.
 */
import type { FileWake, PushResult } from "@studium-autopilot/connector";
import { importSigningKey, signJwt } from "./jwt";
import { assistantName, remainingSeconds } from "./notice";
import type { PushFetch } from "./pushFetch";

export interface FcmConfig {
  key: CryptoKey;
  email: string;
  project: string;
}

const TOKEN_URL = "https://oauth2.googleapis.com/token";
const SCOPE = "https://www.googleapis.com/auth/firebase.messaging";
/** How long FCM keeps a message for a phone that is off: at most the request's hour (`COPY_MS`). */
const KEEP_S = 3_600;
const EARLY_MS = 5 * 60_000;

/** The configuration from the service account's JSON key, or null when it is missing or malformed (then nothing is pushed). */
export async function fcmConfig(env: { FCM_SERVICE_ACCOUNT?: string }): Promise<FcmConfig | null> {
  let account: Record<string, unknown>;
  try {
    account = JSON.parse(env.FCM_SERVICE_ACCOUNT ?? "") as Record<string, unknown>;
  } catch {
    return null;
  }
  const { client_email: email, project_id: project, private_key: pem } = account ?? {};
  if (typeof email !== "string" || !/^[^@\s]+@[a-z0-9.-]+$/.test(email)) return null;
  if (typeof project !== "string" || !/^[a-z][a-z0-9-]{4,29}$/.test(project) || typeof pem !== "string") return null;
  const key = await importSigningKey(pem, "RS256");
  return key === null ? null : { key, email, project };
}

/** Google's error status (`UNREGISTERED`, …) of an answer, or null. */
async function statusOf(response: Response): Promise<string | null> {
  try {
    const body = (await response.json()) as { error?: { status?: unknown; details?: { errorCode?: unknown }[] } };
    const code = body.error?.details?.find((detail) => typeof detail.errorCode === "string")?.errorCode;
    return typeof code === "string" ? code : typeof body.error?.status === "string" ? body.error.status : null;
  } catch {
    return null;
  }
}

/** Sends one wake-up to an FCM registration token. Pushes at once share one access token, the one being taken included. */
export function fcmSender(config: FcmConfig, fetcher: PushFetch, now: () => number) {
  let access: { token: string; until: number } | null = null;
  let taking: Promise<string | null> | null = null;
  function accessToken(): Promise<string | null> {
    if (access !== null && now() < access.until) return Promise.resolve(access.token);
    taking ??= takeToken().finally(() => {
      taking = null;
    });
    return taking;
  }
  async function takeToken(): Promise<string | null> {
    const at = Math.floor(now() / 1000);
    const assertion = await signJwt(
      config.key,
      "RS256",
      { typ: "JWT" },
      { iss: config.email, scope: SCOPE, aud: TOKEN_URL, iat: at, exp: at + 3_600 },
    );
    const response = await fetcher(TOKEN_URL, {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion }).toString(),
    });
    if (response?.status !== 200) return null;
    try {
      const body = (await response.json()) as { access_token?: unknown; expires_in?: unknown };
      if (typeof body.access_token !== "string" || typeof body.expires_in !== "number") return null;
      access = { token: body.access_token, until: now() + body.expires_in * 1000 - EARLY_MS };
      return access.token;
    } catch {
      return null;
    }
  }
  return async (target: { token: string }, wake: FileWake): Promise<PushResult> => {
    const token = await accessToken();
    if (token === null) return "failed";
    // Read after the token, whose exchange may have taken the request past its hour.
    const ttlS = remainingSeconds(wake.expiresAt, now(), KEEP_S);
    if (ttlS === 0) return "failed";
    const response = await fetcher(`https://fcm.googleapis.com/v1/projects/${config.project}/messages:send`, {
      method: "POST",
      headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
      body: JSON.stringify({
        message: {
          token: target.token,
          data: { request: wake.id, assistant: assistantName(wake.assistant) },
          android: { priority: "HIGH", ttl: `${ttlS}s` },
        },
      }),
    });
    if (response === null) return "failed";
    if (response.status === 200) return "sent";
    // The address is no longer the app's: forget it, so the app registers a new one.
    // Only Google's word for this token: a 404 without it can be the Worker's project (`FCM_SERVICE_ACCOUNT`), not the address.
    if ((await statusOf(response)) === "UNREGISTERED") return "gone";
    if (response.status === 401 && access?.token === token) access = null;
    return "failed";
  };
}
