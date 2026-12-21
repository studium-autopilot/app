/**
 * Calendar feed links that the logged-in session discovers, so the student never copies them: the ILIAS calendar and the Alma
 * timetable. They are then fetched anonymously, so background refresh needs no password. When a stored link stops working,
 * `renewFeedLink` gets a new one through the login, at most once a day per feed, counted from the attempt: a feed that fails for
 * another reason must not log in every hour. Measured dead links: ILIAS answers 200 with an empty page, Alma 200 with a calendar
 * without events (`fixtures/ilias-markup.md`).
 */
import type { Clock } from "@studium-autopilot/core";
import { ALMA_BRAKES } from "../alma/session";
import type { Read } from "../html/read";
import { unavailableStatus, type Session, type Unavailable } from "../http/session";
import type { AbortSignalLike } from "../http/transport";
import type { LoginFailed } from "./attempt";

export type FeedId = "ilias-calendar" | "alma-timetable";

const RENEWAL_INTERVAL_MS = 24 * 60 * 60 * 1000;

/** What a discovery returns: the link, or why there is none (same shapes as the ILIAS client and Alma results). */
export type FeedRead = Read<string> | LoginFailed | Unavailable;

/** One GET of a feed link: its text, a dead link (4xx), or server trouble, which is never a reason to renew. */
export type FeedFetch = { kind: "text"; text: string } | { kind: "dead"; status: number } | Unavailable;

/** Fetches a feed through its service's session (allowlist, throttle). 429 and 5xx, for Alma also its 403 brake, are `unavailable`. */
export async function fetchFeed(
  session: Session,
  url: string,
  signal: AbortSignalLike | null = null,
): Promise<FeedFetch> {
  const page = await session.fetchPage({ url, signal });
  const unavailable = unavailableStatus(page.status, page.headers, session.service === "alma" ? ALMA_BRAKES : [429]);
  if (unavailable) return unavailable;
  return page.status >= 400 ? { kind: "dead", status: page.status } : { kind: "text", text: page.body };
}

/** Device-local: when each feed was last renewed (attempted, not necessarily successfully). */
export interface FeedRenewalStore {
  lastRenewal(feed: FeedId): Promise<number | null>;
  setLastRenewal(feed: FeedId, at: number): Promise<void>;
}

export interface FeedRenewalDeps {
  /** The feed's discovery through the login: `IliasClient.calendarFeedUrl` or `Alma.timetableFeedUrl`. */
  discover: (signal: AbortSignalLike | null) => Promise<FeedRead>;
  store: FeedRenewalStore;
  clock: Clock;
}

export type RenewResult =
  | { kind: "renewed"; url: string }
  /** The service still issues the same link: the problem is elsewhere, or the feed is really empty. */
  | { kind: "unchanged" }
  | { kind: "skipped"; nextAttemptAt: number }
  | { kind: "failed"; read: Exclude<FeedRead, { kind: "ok" }> };

/** A new link for a feed whose stored one (`currentUrl`, "" for none) stopped working, unless one was tried within 24 h. */
export async function renewFeedLink(
  feed: FeedId,
  currentUrl: string,
  deps: FeedRenewalDeps,
  signal: AbortSignalLike | null = null,
): Promise<RenewResult> {
  const last = await deps.store.lastRenewal(feed);
  const now = deps.clock.now();
  if (last !== null && now - last < RENEWAL_INTERVAL_MS)
    return { kind: "skipped", nextAttemptAt: last + RENEWAL_INTERVAL_MS };
  await deps.store.setLastRenewal(feed, now);
  const read = await deps.discover(signal);
  if (read.kind !== "ok") return { kind: "failed", read };
  return read.value === currentUrl.trim() ? { kind: "unchanged" } : { kind: "renewed", url: read.value };
}
