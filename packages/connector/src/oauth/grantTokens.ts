/**
 * A grant's tokens, ported from the prototype (`mcp-oauth.mjs`, three adversarial reviews, live with claude.ai since 01.11.).
 * Access tokens last an hour, refresh tokens 30 days idle; a grant lives as long as it is used. Every refresh rotates both. The refresh token
 * redeemed last stays valid until the new one is used: a client whose answer got lost asks again with it and gets another pair,
 * up to `REPLAYS` times. Any other refresh token the grant issued, used again, means a thief: the grant ends for both. A token
 * whose grant id is real but which was never issued changes nothing, so knowing an id ends no one's connection.
 */
import type { Platform } from "../crypto";
import { hashSecret, newToken, wrapKey } from "../keys";
import type { GrantRecord, GrantTokens, TokenSlot } from "../store";

const HOUR = 3_600_000;
const DAY = 24 * HOUR;

export const LIFETIMES = {
  access: HOUR,
  refreshIdle: 30 * DAY,
  authorizationCode: 60_000,
  session: 10 * 60_000,
  pairing: 10 * 60_000,
} as const;

/** Extra pairs for the last redeemed refresh token (parallel refreshes, a lost answer); after that it counts as stolen. */
export const REPLAYS = 2;
/** Refresh token hashes remembered per grant to tell a stolen one from a made-up one. */
const ISSUED = 100;
/** Older access tokens kept beside the newest while a client switches. */
const OLDER_ACCESS = 2;

export interface TokenResponse {
  access_token: string;
  token_type: "Bearer";
  expires_in: number;
  refresh_token: string;
  scope: string;
}

export interface Issued {
  tokens: GrantTokens;
  refreshExpiresAt: number;
  response: TokenResponse;
}

async function slot(
  platform: Platform,
  token: string,
  purpose: "access" | "refresh",
  grantId: string,
  key: Uint8Array,
  expiresAt: number,
): Promise<TokenSlot> {
  return {
    hash: await hashSecret(platform, token),
    expiresAt,
    key: await wrapKey(platform, platform.utf8Encode(token), purpose, grantId, key),
  };
}

export const latestRefresh = (tokens: GrantTokens): number =>
  Math.max(0, ...tokens.refresh.map((one) => one.expiresAt), tokens.redeemed?.expiresAt ?? 0);

/**
 * A new access and refresh token for `grant`, K wrapped under each. Normally the new refresh token replaces the others; with
 * `alongside` (a replay) it joins them, since only the client knows which answer it kept.
 */
export async function issueTokens(
  platform: Platform,
  grant: Pick<GrantRecord, "id" | "scope">,
  key: Uint8Array,
  before: GrantTokens | null,
  now: number,
  options: { alongside?: boolean; redeemed?: GrantTokens["redeemed"] } = {},
): Promise<Issued> {
  const access = newToken(platform, grant.id);
  const refresh = newToken(platform, grant.id);
  const accessExpiresAt = now + LIFETIMES.access;
  const refreshSlot = await slot(platform, refresh, "refresh", grant.id, key, now + LIFETIMES.refreshIdle);
  const tokens: GrantTokens = {
    access: [
      ...(before?.access ?? []).filter((one) => one.expiresAt > now).slice(-OLDER_ACCESS),
      await slot(platform, access, "access", grant.id, key, accessExpiresAt),
    ],
    refresh: options.alongside ? [...(before?.refresh ?? []).slice(-REPLAYS), refreshSlot] : [refreshSlot],
    redeemed: options.redeemed !== undefined ? options.redeemed : (before?.redeemed ?? null),
    issued: [...(before?.issued ?? []), refreshSlot.hash].slice(-ISSUED),
  };
  return {
    tokens,
    refreshExpiresAt: latestRefresh(tokens),
    response: {
      access_token: access,
      token_type: "Bearer",
      expires_in: Math.max(1, Math.floor((accessExpiresAt - now) / 1000)),
      refresh_token: refresh,
      scope: grant.scope,
    },
  };
}

export type RefreshMatch =
  /** A live refresh token: rotate. */
  | { kind: "current"; slot: TokenSlot }
  /** The one redeemed last, asked again: another pair beside the others. */
  | { kind: "replay"; slot: TokenSlot & { replays: number } }
  /** One the grant issued earlier: stolen, the grant ends. */
  | { kind: "reused" }
  /** Expired, or never issued: refused, nothing changes. */
  | { kind: "invalid" };

export function matchRefresh(tokens: GrantTokens, hash: string, now: number): RefreshMatch {
  const current = tokens.refresh.find((one) => one.hash === hash);
  if (current) return current.expiresAt > now ? { kind: "current", slot: current } : { kind: "invalid" };
  const redeemed = tokens.redeemed;
  if (redeemed?.hash === hash) {
    if (redeemed.expiresAt <= now) return { kind: "invalid" };
    if (redeemed.replays < REPLAYS) return { kind: "replay", slot: redeemed };
  }
  return tokens.issued.includes(hash) ? { kind: "reused" } : { kind: "invalid" };
}

/** True when `hash` is any live secret of the grant (for revocation). */
export const holdsToken = (tokens: GrantTokens, hash: string): boolean =>
  tokens.access.some((one) => one.hash === hash) ||
  tokens.refresh.some((one) => one.hash === hash) ||
  tokens.redeemed?.hash === hash;
