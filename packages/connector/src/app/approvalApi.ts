/**
 * The app's side of approving a sign-in (docs/connector.md › Approving in the app), authenticated as every link route is.
 * `POST /v1/link/approval` with the request token the app was opened with: what asks, as the consent page names it, and whether
 * the link has a place left; nothing is written. `POST /v1/link/approval/answer` with the token and `yes` (and K, as a code
 * request sends it) or `no`: the answer is stored for this link, and the browser that holds the sign-in finishes with it. A request
 * is answered once, by whichever link answers first; it runs out with its sign-in. An answer counts as one of the link's pairing
 * codes of the Berlin day, since it ends in a sign-in as a code does, so the codes' cap bounds the rows it writes.
 */
import { berlinToday } from "@studium-autopilot/core";
import { readKey } from "../bytes";
import type { ServerDeps } from "../deps";
import { emptyResponse, jsonResponse, type HttpRequest, type HttpResponse } from "../http";
import { KEY_BYTES, randomId, wrapKey } from "../keys";
import { approvalLookup, approvalSecret, openApprovalToken } from "../oauth/approval";
import { serverOf } from "../oauth/params";
import { MAX_GRANTS } from "../oauth/token";
import type { LinkRecord } from "../store";

const fail = (status: number, error: string, headers: Record<string, string> = {}) => jsonResponse(status, { error }, headers);

function readJson(request: HttpRequest): Record<string, unknown> | null {
  try {
    const body: unknown = JSON.parse(request.body);
    return typeof body === "object" && body !== null && !Array.isArray(body) ? (body as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

/** `/v1/link/approval` (`answer` false) and `/v1/link/approval/answer`; `perDay`: the link's pairing codes a Berlin day. */
export async function approvalRoute(deps: ServerDeps, request: HttpRequest, link: LinkRecord, answer: boolean, perDay: number): Promise<HttpResponse> {
  const body = readJson(request);
  const token = await openApprovalToken(deps.platform, deps.pepper, serverOf(request).issuer, body?.token);
  if (token === null) return fail(400, "invalid_request");
  const said = body?.answer;
  const key = said === "yes" ? readKey(body?.key, KEY_BYTES) : null;
  if (answer && (said !== "yes" && said !== "no")) return fail(400, "invalid_request");
  if (answer && said === "yes" && key === null) return fail(400, "invalid_request");
  const now = deps.clock.now();
  if (token.expiresAt <= now) return fail(410, "expired");
  const lookup = await approvalLookup(deps.platform, deps.pepper, token.id);
  const places = await deps.store.grantPlaces(link.id, MAX_GRANTS);
  const full = places.taken >= places.places;

  if (!answer) {
    if ((await deps.store.approvals.get(lookup, now)) !== null) return fail(409, "answered");
    return jsonResponse(200, { client: token.client, kind: token.kind, to: token.to, expires_at: token.expiresAt, max_connections: places.places, full });
  }
  if (said === "yes" && full) return fail(409, "full");
  const wrapped = key === null ? null : await wrapKey(deps.platform, approvalSecret(deps.platform, deps.pepper, token.id), "approval", link.id, key);
  const record = { linkId: link.id, answer: said === "yes" ? ("yes" as const) : ("no" as const), key: wrapped, expiresAt: token.expiresAt, nonce: randomId(deps.platform) };
  switch (await deps.store.approvals.put(lookup, record, now, { day: berlinToday(deps.clock), perDay })) {
    case "stored":
      return emptyResponse(204);
    case "answered":
      return fail(409, "answered");
    case "limited":
      return jsonResponse(429, { error: "rate_limited", retry_after: 3600 }, { "retry-after": "3600" });
    case "gone":
      return fail(404, "not_found");
  }
}
