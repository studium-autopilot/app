/**
 * `POST /register` (RFC 7591), for clients that know only dynamic registration (Gemini CLI, Gemini DCR fallback, Cursor). A client
 * registers its redirect URIs, HTTPS or loopback only, and nothing else: every client is public (`none`, PKCE), whatever it asked
 * for, and its name is not kept, since anyone can register any name. Anyone may register, so a registration is small (up to 10
 * redirect URIs, 1 KB total), none is stored when the connector is full or the day's registrations reached their cap, and one that
 * has no grant an hour later is deleted by the hourly janitor (`janitor.ts`): the sign-in it was made for takes minutes
 * (docs/connector.md › Limits).
 */
import { roomLeft } from "../app/capacity";
import type { ServerDeps } from "../deps";
import { jsonResponse, type HttpRequest, type HttpResponse } from "../http";
import { randomId } from "../keys";
import { redirectKind } from "./redirects";

const MAX_BODY = 8_192;
/** CLIs register one or two loopback redirects; web clients falling back to DCR (e.g. Gemini) register up to 6. */
const MAX_REDIRECTS = 10;
/** The stored list as JSON: what a registration costs in D1. */
const MAX_REDIRECT_BYTES = 1_024;
/**
 * Registrations a UTC day, D1's day, for everyone together: anyone may register (App Attest can't cover CLIs), and each costs
 * 4 of the day's 100,000 rows (3 written, 1 when the janitor deletes it), so the day's registrations take at most 20 % of them
 * (docs/connector.md › Limits).
 */
const REGISTRATIONS_PER_DAY = 5_000;
/**
 * Registered clients at once, at 1,406 bytes each 14.1 MB: their storage stays bounded even on days the janitor can't delete
 * (docs/connector.md › Limits).
 */
const MAX_CLIENTS = 10_000;
const DAY_MS = 86_400_000;
const METADATA_CLIENTS =
  "connect from a client that identifies itself with a client metadata document, such as Claude, ChatGPT, Gemini or VS Code.";

const refuse = (error: "invalid_redirect_uri" | "invalid_client_metadata", description: string) =>
  jsonResponse(400, { error, error_description: description }, { pragma: "no-cache" });

export async function register(deps: ServerDeps, request: HttpRequest): Promise<HttpResponse> {
  if (request.method !== "POST") return jsonResponse(405, { error: "invalid_request" }, { allow: "POST" });
  if (request.body.length > MAX_BODY) return refuse("invalid_client_metadata", "The registration is too large.");
  let body: unknown;
  try {
    body = JSON.parse(request.body);
  } catch {
    return refuse("invalid_client_metadata", "Send the registration as a JSON object.");
  }
  if (typeof body !== "object" || body === null || Array.isArray(body))
    return refuse("invalid_client_metadata", "Send the registration as a JSON object.");
  const metadata = body as Record<string, unknown>;
  const uris = metadata.redirect_uris;
  if (
    !Array.isArray(uris) ||
    uris.length === 0 ||
    uris.length > MAX_REDIRECTS ||
    JSON.stringify(uris).length > MAX_REDIRECT_BYTES
  ) {
    return refuse(
      "invalid_redirect_uri",
      `redirect_uris must list 1 to ${MAX_REDIRECTS} URIs of at most ${MAX_REDIRECT_BYTES} bytes together.`,
    );
  }
  if (!uris.every((uri) => typeof uri === "string" && redirectKind(uri) !== null)) {
    return refuse(
      "invalid_redirect_uri",
      "Each redirect URI must be https, or http on 127.0.0.1, [::1] or localhost, without a fragment.",
    );
  }
  const lists = (field: unknown, needed: string) =>
    field === undefined || (Array.isArray(field) && field.includes(needed));
  if (!lists(metadata.grant_types, "authorization_code") || !lists(metadata.response_types, "code")) {
    return refuse("invalid_client_metadata", "This server issues authorization codes only.");
  }
  if ((await roomLeft(deps)) === null) {
    return jsonResponse(
      503,
      { error: "temporarily_unavailable", error_description: "No client can register right now." },
      { pragma: "no-cache", "retry-after": "86400" },
    );
  }
  const now = deps.clock.now();
  const id = `c_${randomId(deps.platform)}`;
  const limit = { day: Math.floor(now / DAY_MS), perDay: REGISTRATIONS_PER_DAY, max: MAX_CLIENTS };
  const stored = await deps.store.registerClient({ id, redirectUris: uris as string[], createdAt: now }, limit);
  if (stored !== "registered") {
    const [description, retry] =
      stored === "today"
        ? [
            `Too many programs registered with this connector today. Try again tomorrow (after 00:00 UTC), or ${METADATA_CLIENTS}`,
            Math.ceil((DAY_MS - (now % DAY_MS)) / 1000),
          ]
        : [
            `Too many programs are registered with this connector right now. Try again in an hour, or ${METADATA_CLIENTS}`,
            3600,
          ];
    return jsonResponse(
      503,
      { error: "temporarily_unavailable", error_description: description },
      { pragma: "no-cache", "retry-after": `${retry}` },
    );
  }
  return jsonResponse(
    201,
    {
      client_id: id,
      client_id_issued_at: Math.floor(now / 1000),
      redirect_uris: uris,
      token_endpoint_auth_method: "none",
      grant_types: ["authorization_code", "refresh_token"],
      response_types: ["code"],
    },
    { pragma: "no-cache" },
  );
}
