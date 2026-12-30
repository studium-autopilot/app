import type { Clock } from "@studium-autopilot/core";
import { MENSA_HOST } from "../config";
import { isUniError } from "../errors";
import type { AbortSignalLike } from "../http/transport";
import type { Session } from "../http/session";
import { readMealPlan } from "./read";
import type { Canteen, MealPlanResult } from "./types";

/** A Mensa's three weeks are about 90 KB. */
export const MEAL_PLAN_MAX_BYTES = 2 * 1024 * 1024;

/**
 * The feed of one canteen, from the Studierendenwerk itself: OpenMensa, a third party's daily scraper, once showed a closed
 * canteen open. The site sends it with a year's `max-age`, so iOS's URL cache would keep serving the first answer:
 * `t` (minutes since 1970) makes every minute a new URL, as the central data's manifest does.
 */
export function mealPlanUrl(canteen: Canteen, now: number): string {
  return `https://${MENSA_HOST}/wp-json/mealplans/v1/canteens/${encodeURIComponent(canteen.feed)}?lang=de&t=${Math.floor(now / 60_000)}`;
}

/**
 * A page of the Studierendenwerk through a `mensa` session (allowlist, throttle, User-Agent; no login and no cookies of ILIAS or
 * Alma). No connection is `offline`; an error status `unavailable`; an answer from elsewhere or too large `unrecognised`. Nothing
 * is retried here.
 */
export async function fetchFrom(
  session: Session,
  request: { url: string; maxBytes: number; signal: AbortSignalLike | null },
): Promise<
  { kind: "page"; body: string } | { kind: "offline" | "unrecognised" } | { kind: "unavailable"; status: number }
> {
  if (session.service !== "mensa") throw new Error("fetchFrom: needs a mensa session");
  try {
    const page = await session.fetchPage(request);
    return page.status === 200 ? { kind: "page", body: page.body } : { kind: "unavailable", status: page.status };
  } catch (error) {
    if (isUniError(error) && (error.kind === "network" || error.kind === "timeout" || error.kind === "aborted"))
      return { kind: "offline" };
    if (isUniError(error)) return { kind: "unrecognised" };
    throw error;
  }
}

/** One canteen's plan; a body that isn't the feed's shape is `unrecognised`. */
export async function fetchMealPlan(
  session: Session,
  canteen: Canteen,
  clock: Clock,
  signal: AbortSignalLike | null = null,
): Promise<MealPlanResult> {
  const page = await fetchFrom(session, {
    url: mealPlanUrl(canteen, clock.now()),
    maxBytes: MEAL_PLAN_MAX_BYTES,
    signal,
  });
  return page.kind === "page" ? readMealPlan(page.body, canteen.feed) : page;
}
