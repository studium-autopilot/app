/**
 * What an answer of the relay other than the one asked for means for a device (docs/relay.md › Limits, › Budgets and the brake):
 * one reading for the sync and the setup steps on every device kind, so each obeys a refusal for the same scope until its
 * `retry-after`. Refused requests still reach the Worker, so obeying is what holds the relay to its share of the free plan.
 * - 401 (`removed`, or a token the server doesn't take): the server no longer knows this device; nothing more goes with it.
 * - 503 `relay_paused` with scope `writes` (the brake's step 2) and 429 `device_puts` / `space_puts` (a day's uploads used up):
 *   uploads wait; lists and reads go on, so the device still receives.
 * - 503 without a scope (step 3, the relay off), any other 429 (a device's requests or rows read for the day): nothing goes.
 * - 507 (the space's bytes or files), 413 (a file over 4 MB), 503 `relay_storage_full`: no room; the files wait on the device.
 * - 409 `busy` (another upload of the same file runs) or `claim_lost`: the write is tried again at the next sync.
 * - 503 `relay_full` (scope `new_devices`) refuses only creating and joining, and 429 `joins_today` (the space's codes of the
 *   day used up) only a new code: never a sync request, and nothing is kept for either.
 * - 409 `devices_full`, 404 `no_join`, 403 and 409 `challenge_used` answer only a setup step.
 */
import type { RelayPlatform } from "../platform";
import { bodyOf, failed, type ClientAnswer, type SetupFailed } from "./http";

export type Refusal =
  | { kind: "pause"; scope: "all" | "writes"; until: number }
  | { kind: "removed" }
  | { kind: "full" }
  | { kind: "busy" }
  | { kind: "new-devices" }
  | { kind: "joins-today" }
  | { kind: "devices-full" }
  | { kind: "no-join" }
  | { kind: "proof" }
  /** Anything else (a 5xx of the server or of Cloudflare's edge, a 404 while the relay is switched off): nothing is kept. */
  | { kind: "other" };

/** A pause the server named without a time: the relay always names one, Cloudflare's edge may not. */
const DEFAULT_PAUSE_MS = 15 * 60_000;
/**
 * The longest pause a device takes: the relay's run until the next midnight in Berlin or UTC, so at most a day. A longer one (a
 * server that misbehaves) is cut to this, and a stored pause further ahead than this (the device's clock set back) has ended.
 */
export const MAX_PAUSE_MS = 25 * 60 * 60_000;

/** When a pause the answer asks for ends: `retry-after` in seconds, as the relay sends it, within `MAX_PAUSE_MS`. */
function untilOf(answer: ClientAnswer, now: number): number {
  const header = answer.header("retry-after")?.trim() ?? "";
  const ms = /^\d{1,9}$/.test(header) ? Number(header) * 1000 : DEFAULT_PAUSE_MS;
  return now + Math.min(Math.max(ms, 1000), MAX_PAUSE_MS);
}

const textOf = (value: unknown): string => (typeof value === "string" ? value : "");

export function refusalOf(platform: RelayPlatform, answer: ClientAnswer, now: number): Refusal {
  const { status } = answer;
  if (status === 401) return { kind: "removed" };
  if (status === 413 || status === 507) return { kind: "full" };
  const body = bodyOf(platform, answer);
  const [error, scope] = [textOf(body?.error), textOf(body?.scope)];
  if (status === 409) {
    if (error === "devices_full") return { kind: "devices-full" };
    return error === "challenge_used" ? { kind: "proof" } : { kind: "busy" };
  }
  if (status === 404 && error === "no_join") return { kind: "no-join" };
  // Every 403 but the one for a browser's `Origin`, which no app request carries: the creation gate's.
  if (status === 403 && error !== "forbidden") return { kind: "proof" };
  if (status === 429) {
    if (error === "joins_today") return { kind: "joins-today" };
    const uploads = error === "device_puts" || error === "space_puts";
    return { kind: "pause", scope: uploads ? "writes" : "all", until: untilOf(answer, now) };
  }
  if (status === 503) {
    if (error === "relay_storage_full") return { kind: "full" };
    if (scope === "writes") return { kind: "pause", scope: "writes", until: untilOf(answer, now) };
    if (error === "relay_full" || scope === "new_devices") return { kind: "new-devices" };
    // The relay's step 3; a 503 that isn't the relay's (no error of its own) pauses only where it names a time.
    if (error === "relay_paused" || answer.header("retry-after") !== null)
      return { kind: "pause", scope: "all", until: untilOf(answer, now) };
  }
  return { kind: "other" };
}

/** Whether a pause that ends at `until` still holds at `now`; one further ahead than any a device takes has ended. */
export const holds = (until: number | null, now: number): boolean =>
  until !== null && now < until && until - now <= MAX_PAUSE_MS;

/**
 * Whether the answer to deleting a device says the server no longer has it: deleted now (204), its slot gone before (404
 * `no_device`), or its credential no longer known (401: removed, or its space deleted). A 404 of another kind isn't: the relay
 * switched off answers every path so (`not_found`).
 */
export const deviceGone = (platform: RelayPlatform, answer: ClientAnswer): boolean =>
  answer.status === 204 ||
  answer.status === 401 ||
  (answer.status === 404 && bodyOf(platform, answer)?.error === "no_device");

/**
 * Whether a read's answer says the file isn't there: only the relay's own 404 `no_file`. Any other 404 (the relay switched off
 * answers every path `not_found`) says nothing of the file.
 */
export const fileMissing = (platform: RelayPlatform, answer: ClientAnswer): boolean =>
  answer.status === 404 && bodyOf(platform, answer)?.error === "no_file";

/** What a refusal means for a setup step: its reason, and the answer, which the caller obeys for its scope (`refusalOf`). */
export function failureOf(platform: RelayPlatform, answer: ClientAnswer): SetupFailed {
  // The time only bounds a pause, which a setup step names as `paused` whatever its scope; the caller reads it with its own clock.
  const refusal = refusalOf(platform, answer, 0);
  switch (refusal.kind) {
    case "removed":
    case "new-devices":
    case "joins-today":
    case "devices-full":
    case "no-join":
    case "proof":
      return failed(refusal.kind, answer);
    case "pause":
      return failed("paused", answer);
    default:
      return failed("server", answer);
  }
}
