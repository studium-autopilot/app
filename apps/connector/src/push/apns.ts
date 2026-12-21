/**
 * APNs (docs/connector.md › Files › Push): an alert push, the student's prompt to tap ("<assistant> möchte eine Unterlage, tippen
 * zum Senden", `notice.ts`), at interruption level `active` in the app's category, with `mutable-content` so the app's notification
 * service extension runs before it shows, also when the app was swiped away (a silent push wouldn't wake it then, and is throttled
 * to a few an hour). Beside it the payload holds the request's id and the assistant's name, never a title, document, course or
 * page (the lock screen, rule 10). The provider token is an ES256 JWT of the key `APNS_KEY` (`APNS_KEY_ID`) for the team of
 * `APNS_APP_ID` (`<team id>.<bundle id>`, as the App ID is written), whose bundle id is the topic; an isolate makes a new one
 * every 50 minutes, since Apple refuses one older than an hour and more than one new one in 20 minutes.
 */
import type { FileWake, PushResult } from "@studium-autopilot/connector";
import { importSigningKey, signJwt } from "./jwt";
import { assistantName, NOTICE_CATEGORY, noticeBody, remainingSeconds } from "./notice";
import type { PushFetch } from "./pushFetch";

export interface ApnsConfig {
  key: CryptoKey;
  keyId: string;
  teamId: string;
  /** The app's bundle id. */
  topic: string;
}

export interface ApnsEnv {
  /** The APNs auth key's `.p8` text (PKCS#8, P-256), from Apple's developer portal. */
  APNS_KEY?: string;
  /** Its 10-character key id. */
  APNS_KEY_ID?: string;
  /** `<team id>.<bundle id>` of the app the pushes go to. */
  APNS_APP_ID?: string;
}

const TOKEN_MS = 50 * 60_000;
/** How long APNs keeps a push for a phone that is off: the request's hour (`COPY_MS`). */
const KEEP_S = 3_600;

/** The alert the student sees and taps, which lights the screen as any notification does (`active`, not time-sensitive). */
const apsOf = (assistant: string) => ({
  alert: { body: noticeBody(assistant) },
  "mutable-content": 1,
  "interruption-level": "active",
  category: NOTICE_CATEGORY,
});

/** The configuration from the Worker's secrets, or null when any is missing or malformed (then nothing is pushed). */
export async function apnsConfig(env: ApnsEnv): Promise<ApnsConfig | null> {
  const keyId = (env.APNS_KEY_ID ?? "").trim();
  const appId = /^([A-Z0-9]{10})\.([A-Za-z0-9][A-Za-z0-9.-]*)$/.exec((env.APNS_APP_ID ?? "").trim());
  if (!/^[A-Z0-9]{10}$/.test(keyId) || !appId?.[1] || !appId[2] || !env.APNS_KEY) return null;
  const key = await importSigningKey(env.APNS_KEY, "ES256");
  return key === null ? null : { key, keyId, teamId: appId[1], topic: appId[2] };
}

async function reasonOf(response: Response): Promise<string | null> {
  try {
    const body = (await response.json()) as { reason?: unknown };
    return typeof body.reason === "string" ? body.reason : null;
  } catch {
    return null;
  }
}

/**
 * Sends one wake-up to an APNs device token. Pushes at once share one provider token, the one being signed included: each new
 * one counts against Apple's one in 20 minutes.
 */
export function apnsSender(config: ApnsConfig, fetcher: PushFetch, now: () => number) {
  let provider: { token: Promise<string>; at: number } | null = null;
  const providerToken = (): Promise<string> => {
    if (provider === null || now() - provider.at >= TOKEN_MS) {
      const at = now();
      const token = signJwt(
        config.key,
        "ES256",
        { kid: config.keyId },
        { iss: config.teamId, iat: Math.floor(at / 1000) },
      );
      provider = { token, at };
      // A signing that failed isn't kept: the next push signs again.
      token.catch(() => {
        if (provider?.token === token) provider = null;
      });
    }
    return provider.token;
  };
  return async (target: { token: string; sandbox: boolean }, wake: FileWake): Promise<PushResult> => {
    const host = target.sandbox ? "api.sandbox.push.apple.com" : "api.push.apple.com";
    const name = assistantName(wake.assistant);
    const used = providerToken();
    const bearer = await used;
    // Read after the signing, which may have taken the request past its hour.
    const atMs = now();
    const ttlS = remainingSeconds(wake.expiresAt, atMs, KEEP_S);
    if (ttlS === 0) return "failed";
    const response = await fetcher(`https://${host}/3/device/${target.token}`, {
      method: "POST",
      headers: {
        authorization: `bearer ${bearer}`,
        "apns-topic": config.topic,
        "apns-push-type": "alert",
        "apns-priority": "10",
        "apns-expiration": `${Math.floor(atMs / 1000) + ttlS}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({ aps: apsOf(name), request: wake.id, assistant: name }),
    });
    if (response === null) return "failed";
    if (response.status === 200) return "sent";
    const reason = await reasonOf(response);
    // The address is no longer the app's, or not one for the environment the app named: forget it, so the app registers a new one.
    // Not `DeviceTokenNotForTopic`: the topic is the Worker's `APNS_APP_ID`, so a wrong setting would forget every phone's address.
    if (response.status === 410 || reason === "BadDeviceToken") return "gone";
    // A provider token Apple refused: the next push makes a new one, unless another push already did.
    if (response.status === 403 && provider?.token === used) provider = null;
    return "failed";
  };
}
