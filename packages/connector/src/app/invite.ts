/**
 * Phase 3's gate on new links: `POST /v1/link` needs the connector's invite, a Worker secret (`wrangler secret put INVITE`), in
 * the body's `invite`. Credentials are free otherwise, and 15 at their limits use up D1's day (docs/connector.md › Limits). The
 * check runs before anything is read from or written to D1. The app links with App Attest instead (`linkGate.ts`).
 */
import type { ServerDeps } from "../deps";
import { jsonResponse, type HttpResponse } from "../http";

/**
 * Null when `sent` is the invite, else the 403. Both are hashed and the digests compared byte by byte without an early exit, so
 * the time doesn't say how much of a guess was right, nor how long the invite is.
 */
export async function inviteRefusal(
  deps: Pick<ServerDeps, "invite" | "platform" | "alert">,
  sent: unknown,
): Promise<HttpResponse | null> {
  const refused = jsonResponse(403, {
    error: "invite_required",
    message: "Creating a link needs this connector's invite in the request's `invite` field.",
  });
  if (deps.invite === null) {
    deps.alert?.({ alert: "invite_unset" });
    return refused;
  }
  if (typeof sent !== "string") return refused;
  const [given, expected] = await Promise.all([
    deps.platform.crypto.sha256(deps.platform.utf8Encode(sent)),
    deps.platform.crypto.sha256(deps.platform.utf8Encode(deps.invite)),
  ]);
  let difference = 0;
  for (let i = 0; i < expected.length; i++) difference |= (given[i] ?? 0) ^ (expected[i] ?? 0);
  return difference === 0 ? null : refused;
}
