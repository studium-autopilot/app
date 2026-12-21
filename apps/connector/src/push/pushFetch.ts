/**
 * The only way the push senders reach outside (docs/connector.md › Files › Push): HTTPS to Apple's and Google's push and token
 * hosts and nowhere else, no redirect followed, no cookie, a time limit on each request. A request to any other host is refused
 * before it goes, so a token or a malformed address can't send the Worker elsewhere.
 */

/** Apple's two APNs environments, Google's OAuth token endpoint and FCM. */
export const PUSH_HOSTS: ReadonlySet<string> = new Set([
  "api.push.apple.com",
  "api.sandbox.push.apple.com",
  "oauth2.googleapis.com",
  "fcm.googleapis.com",
]);
const TIMEOUT_MS = 5_000;

/** An answer of a push host, or null when the request was refused here, failed or timed out. */
export type PushFetch = (
  url: string,
  init: { method: "POST"; headers: Record<string, string>; body: string },
) => Promise<Response | null>;

export function pushFetch(fetcher: typeof fetch): PushFetch {
  return async (url, init) => {
    let parsed: URL;
    try {
      parsed = new URL(url);
    } catch {
      return null;
    }
    if (
      parsed.protocol !== "https:" ||
      parsed.port !== "" ||
      parsed.username !== "" ||
      !PUSH_HOSTS.has(parsed.hostname)
    )
      return null;
    try {
      const response = await fetcher(parsed.href, {
        ...init,
        redirect: "manual",
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      return response.status >= 300 && response.status < 400 ? null : response;
    } catch {
      return null;
    }
  };
}
