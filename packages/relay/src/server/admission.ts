/**
 * What the brake refuses before a route runs (design §3a), in memory and before D1. Each step refuses its routes only, and a
 * route outside `/v1/sync/` never reaches the relay at all:
 * - step 1, no new devices: `POST /space` and `POST /join/claim`, 503 `relay_full` with the scope `new_devices`;
 * - step 2, no writes: file PUTs, labels and new codes as well, 503 `relay_paused` with the scope `writes`; lists, reads and removals go on;
 * - step 3, off: every relay path, 503 `relay_paused` without a scope, answered before the path is even looked up.
 * Apart from the steps, the routes no device's credential carries (`challenge`, `space`, `join/claim`) stop alone at their own
 * budget (every request without a valid credential stops counting into the day's requests there, `relay.ts`), so a flood can't
 * turn the devices' sync off; and a device that reached its day's cap in this isolate is 429
 * until 00:00 UTC. Every answer carries `retry-after`, which the app obeys for that scope.
 */
import { BUDGETS, type Step } from "./budgets";
import { nextUtcMidnight, secondsUntil, type RelayDeps } from "./deps";
import { refusal, type RelayRequest, type RelayResponse } from "./http";

/** The routes no device's credential carries. */
export const UNAUTHENTICATED_ROUTES: ReadonlySet<string> = new Set(["challenge", "space", "join_claim"]);
/** Step 1's. */
export const NEW_DEVICE_ROUTES: ReadonlySet<string> = new Set(["space", "join_claim"]);
/** Step 2's, beside step 1's. */
export const WRITE_ROUTES: ReadonlySet<string> = new Set(["put", "label", "join"]);

export interface Standing {
  step: Step;
  /** When the step ends. */
  until: number;
  /** The day's unauthenticated requests so far, the relay's and this isolate's. */
  unauthenticated: number;
}

export type Admission = { kind: "admitted" } | { kind: "refused"; response: RelayResponse };

const refused = (response: RelayResponse): Admission => ({ kind: "refused", response });

/** Step 3: every relay path, before anything else. */
export const offRefusal = (deps: RelayDeps, standing: Pick<Standing, "until">): RelayResponse =>
  refusal(503, "relay_paused", {}, { "retry-after": secondsUntil(deps, standing.until) });

/** `<space>.<slot>` of the request's credential as written, unchecked; null without one. */
export function credentialKey(request: RelayRequest): string | null {
  const match = /^Bearer ([^.\s]+)\.([^.\s]+)\.[^.\s]+$/.exec((request.header("authorization") ?? "").trim());
  return match ? `${match[1]}.${match[2]}` : null;
}

/** Whether the route `name` may run now; `deviceCap` is the cap this isolate holds the credential's device to, if any. */
export function admit(
  deps: RelayDeps,
  standing: Standing,
  name: string,
  deviceCap: { error: string; until: number } | null,
): Admission {
  const retry = (until: number) => ({ "retry-after": secondsUntil(deps, until) });
  if (UNAUTHENTICATED_ROUTES.has(name) && standing.unauthenticated >= BUDGETS.unauthenticated) {
    return refused(refusal(503, "relay_full", { scope: "new_devices" }, retry(nextUtcMidnight(deps))));
  }
  if (standing.step >= 1 && NEW_DEVICE_ROUTES.has(name))
    return refused(refusal(503, "relay_full", { scope: "new_devices" }, retry(standing.until)));
  if (standing.step >= 2 && WRITE_ROUTES.has(name))
    return refused(refusal(503, "relay_paused", { scope: "writes" }, retry(standing.until)));
  if (deviceCap !== null && !UNAUTHENTICATED_ROUTES.has(name))
    return refused(refusal(429, deviceCap.error, {}, retry(deviceCap.until)));
  return { kind: "admitted" };
}
