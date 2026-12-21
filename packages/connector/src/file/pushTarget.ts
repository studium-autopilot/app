/**
 * Where the server wakes the student's device when an assistant asks for a file (docs/connector.md › Files): an APNs device token
 * (iOS, `sandbox` for a build signed for development) or an FCM registration token (Android). The app seals it under K before it
 * registers it, so a copy of D1 holds no push token; the server opens it while a `get_document` call holds K, and hands it only to
 * Apple's or Google's push server. The Windows app has none: it answers when it comes to the front.
 */
import { openJson, sealJson, SEALED_JSON_OVERHEAD, type JsonOpenPlatform, type JsonSealPlatform } from "./sealedJson";

export const PUSH_TARGET_VERSION = 1;
/**
 * The longest token taken: an APNs token is 64 hex digits, an FCM token about 163 characters. Each link may keep one, so its size
 * counts in D1's budget for 3,000 links (docs/connector.md › Limits).
 */
export const MAX_PUSH_TOKEN = 256;
/** The sealed target at its largest, as base64url text in D1. */
export const MAX_SEALED_PUSH_BYTES = SEALED_JSON_OVERHEAD + MAX_PUSH_TOKEN + 48;

export type PushTarget = { kind: "apns"; token: string; sandbox: boolean } | { kind: "fcm"; token: string };

const APNS_TOKEN = /^(?:[0-9a-f]{2}){32,128}$/;
const FCM_TOKEN = /^[A-Za-z0-9_:-]{32,256}$/;

const associatedData = (linkId: string) => `studium-autopilot push v${PUSH_TARGET_VERSION}\n${linkId}`;

/** The target as JSON holds it, or null when it isn't one. */
export function readPushTarget(value: unknown): PushTarget | null {
  if (typeof value !== "object" || value === null) return null;
  const { kind, token, sandbox } = value as Record<string, unknown>;
  if (typeof token !== "string" || token.length > MAX_PUSH_TOKEN) return null;
  if (kind === "apns" && APNS_TOKEN.test(token) && (sandbox === undefined || typeof sandbox === "boolean"))
    return { kind, token, sandbox: sandbox === true };
  return kind === "fcm" && FCM_TOKEN.test(token) ? { kind, token } : null;
}

/** The app's side: its push address, sealed for its link. */
export function sealPushTarget(
  platform: JsonSealPlatform,
  key: Uint8Array,
  linkId: string,
  target: PushTarget,
): Promise<Uint8Array> {
  if (readPushTarget(target) === null) throw new Error("Not a push target.");
  return sealJson(
    platform,
    key,
    PUSH_TARGET_VERSION,
    associatedData(linkId),
    target.kind === "apns"
      ? { kind: target.kind, token: target.token, sandbox: target.sandbox }
      : { kind: target.kind, token: target.token },
  );
}

/** The target, or null when it doesn't open under K for this link or isn't one. */
export async function openPushTarget(
  platform: JsonOpenPlatform,
  key: Uint8Array,
  linkId: string,
  blob: Uint8Array,
): Promise<PushTarget | null> {
  const opened = await openJson(
    platform,
    key,
    PUSH_TARGET_VERSION,
    associatedData(linkId),
    blob,
    MAX_SEALED_PUSH_BYTES,
  );
  return opened.kind === "ok" ? readPushTarget(opened.value) : null;
}
