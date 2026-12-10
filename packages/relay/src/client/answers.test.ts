/**
 * The one reading of the relay's refusals (`answers.ts`) that the sync and the setup steps share on every device kind: each answer
 * the server gives (docs/relay.md › Limits, › Budgets and the brake), what a device keeps of it, and how a setup step names it.
 */
import { describe, expect, it } from "vitest";
import { webRelayPlatform as platform } from "../testing/platforms";
import { deviceGone, failureOf, holds, MAX_PAUSE_MS, refusalOf } from "./answers";
import type { ClientAnswer } from "./http";

// 3.12.2026, 13:00 in Berlin.
const NOW = 1_796_299_200_000;

const answer = (status: number, body: Record<string, unknown> | null = null, headers: Record<string, string> = {}): ClientAnswer => ({
  status,
  header: (name) => headers[name.toLowerCase()] ?? null,
  body: new TextEncoder().encode(body === null ? "" : JSON.stringify(body)),
});

describe("the relay's refusals, read once for every device kind", () => {
  it("pause uploads only for the brake's step 2 and a day's uploads, every request for step 3 and a device's day, until retry-after", () => {
    const writes = { kind: "pause", scope: "writes", until: NOW + 3600_000 };
    const all = { kind: "pause", scope: "all", until: NOW + 3600_000 };
    expect(refusalOf(platform, answer(503, { error: "relay_paused", scope: "writes" }, { "retry-after": "3600" }), NOW)).toEqual(writes);
    expect(refusalOf(platform, answer(429, { error: "device_puts" }, { "retry-after": "3600" }), NOW)).toEqual(writes);
    expect(refusalOf(platform, answer(429, { error: "space_puts" }, { "retry-after": "3600" }), NOW)).toEqual(writes);
    expect(refusalOf(platform, answer(503, { error: "relay_paused" }, { "retry-after": "3600" }), NOW)).toEqual(all);
    expect(refusalOf(platform, answer(429, { error: "device_requests" }, { "retry-after": "3600" }), NOW)).toEqual(all);
    expect(refusalOf(platform, answer(429, { error: "device_rows_read" }, { "retry-after": "3600" }), NOW)).toEqual(all);
    // Cloudflare's own 503 pauses only where it names a time; a pause past a day is cut to it, one without a time is 15 minutes.
    expect(refusalOf(platform, answer(503), NOW)).toEqual({ kind: "other" });
    expect(refusalOf(platform, answer(503, null, { "retry-after": "999999" }), NOW)).toEqual({ ...all, until: NOW + MAX_PAUSE_MS });
    expect(refusalOf(platform, answer(503, { error: "relay_paused" }), NOW)).toEqual({ ...all, until: NOW + 15 * 60_000 });
  });

  it("never pause syncing for a refusal of new devices or of a new code, and tell every other refusal by its own kind", () => {
    expect(refusalOf(platform, answer(503, { error: "relay_full", scope: "new_devices" }, { "retry-after": "60" }), NOW)).toEqual({ kind: "new-devices" });
    expect(refusalOf(platform, answer(429, { error: "joins_today" }, { "retry-after": "60" }), NOW)).toEqual({ kind: "joins-today" });
    expect(refusalOf(platform, answer(401, { error: "removed" }), NOW)).toEqual({ kind: "removed" });
    for (const full of [answer(507), answer(413), answer(503, { error: "relay_storage_full", scope: "writes" })]) expect(refusalOf(platform, full, NOW)).toEqual({ kind: "full" });
    expect(refusalOf(platform, answer(409, { error: "busy" }), NOW)).toEqual({ kind: "busy" });
    expect(refusalOf(platform, answer(409, { error: "devices_full" }), NOW)).toEqual({ kind: "devices-full" });
    expect(refusalOf(platform, answer(409, { error: "challenge_used" }), NOW)).toEqual({ kind: "proof" });
    expect(refusalOf(platform, answer(403, { error: "proof_refused" }), NOW)).toEqual({ kind: "proof" });
    expect(refusalOf(platform, answer(404, { error: "no_join" }), NOW)).toEqual({ kind: "no-join" });
    expect(refusalOf(platform, answer(404, { error: "not_found" }), NOW)).toEqual({ kind: "other" });
  });

  it("name a setup step's failure from the same reading: every pause is `paused`, whatever its scope", () => {
    const reason = (status: number, body: Record<string, unknown> | null = null) => failureOf(platform, answer(status, body, { "retry-after": "60" })).reason;
    expect(reason(503, { error: "relay_paused", scope: "writes" })).toBe("paused");
    expect(reason(429, { error: "device_requests" })).toBe("paused");
    expect(reason(503, { error: "relay_full", scope: "new_devices" })).toBe("new-devices");
    expect(reason(429, { error: "joins_today" })).toBe("joins-today");
    expect(reason(401)).toBe("removed");
    expect(reason(409, { error: "devices_full" })).toBe("devices-full");
    expect(reason(404, { error: "no_join" })).toBe("no-join");
    expect(reason(403, { error: "gate_off" })).toBe("proof");
    expect(reason(403, { error: "forbidden" })).toBe("server");
    expect(reason(500)).toBe("server");
  });

  it("know a device gone on the server, and a pause that has ended", () => {
    expect([204, 401].map((status) => deviceGone(platform, answer(status)))).toEqual([true, true]);
    expect(deviceGone(platform, answer(404, { error: "no_device" }))).toBe(true);
    expect(deviceGone(platform, answer(404, { error: "not_found" }))).toBe(false);
    expect([holds(NOW + 1, NOW), holds(NOW, NOW), holds(null, NOW), holds(NOW + MAX_PAUSE_MS + 1, NOW)]).toEqual([true, false, false, false]);
  });
});
