import { appAttestCreation, openCreation, type ClientAnswer, type SetupFailed, type SetupFailure } from "@studium-autopilot/relay";
import { describe, expect, it } from "vitest";
import { relayFailureOf, tracedGates } from "./failure";
import { relayPlatformForTests as platform } from "./testing/relayWorld";

const answer = (status: number, body: unknown): ClientAnswer => ({
  status,
  header: () => null,
  body: platform.utf8Encode(typeof body === "string" ? body : JSON.stringify(body)),
});
const failure = (reason: SetupFailure, status = 0, body: unknown = null): SetupFailed => ({ kind: "failed", reason, answer: status ? answer(status, body) : null });

describe("a relay step's failure as the app names it", () => {
  it("tells the gate's refusals apart by the error the server names, on creating and on a join's claim alike", () => {
    const named = (status: number, error: string) => relayFailureOf(platform, failure("proof", status, { error }), null);
    expect(named(403, "gate_off")).toBe("gate-off");
    expect(named(403, "proof_refused")).toBe("proof-refused");
    expect(named(403, "challenge_expired")).toBe("challenge-expired");
    expect(named(409, "challenge_used")).toBe("challenge-used");
    // A refusal a later server may send, or a name that is no cause at all, stays the gate's refusal as such.
    for (const error of ["something_new", "constructor", "__proto__"]) expect(named(403, error)).toBe("proof");
    expect(relayFailureOf(platform, failure("proof", 403, "not json"), null)).toBe("proof");
  });

  it("tells the open gate's pool from the relay's own limit for new devices; a server without the field is the relay's", () => {
    const full = (body: unknown) => relayFailureOf(platform, failure("new-devices", 503, body), null);
    expect(full({ error: "open_full", scope: "new_devices" })).toBe("open-full");
    expect(full({ error: "relay_full", scope: "new_devices" })).toBe("new-devices");
    expect(full({ scope: "new_devices" })).toBe("new-devices");
  });

  it("names a proof this device couldn't give by the gate it tried; only App Attest's is Apple's", () => {
    const tried = (gate: string | null) => relayFailureOf(platform, failure("gate-failed"), gate);
    expect([tried("app-attest"), tried("open"), tried("android-key"), tried(null)]).toEqual(["attest", "work", "other-attest", "other-attest"]);
    expect(relayFailureOf(platform, failure("gate-unsupported"), "app-attest")).toBe("unsupported");
  });

  it("keeps every other reason as the client gives it", () => {
    for (const reason of ["offline", "removed", "paused", "devices-full", "joins-today", "no-join", "code", "broken", "server"] as const) {
      expect(relayFailureOf(platform, failure(reason), "app-attest")).toBe(reason);
    }
  });
});

describe("the gates a space is started through", () => {
  it("note the kind whose proof this device couldn't give, and pass every proof on as it was", async () => {
    const gates = tracedGates(appAttestCreation(platform, async () => ({ kind: "unsupported" })), openCreation(platform, async () => undefined));
    expect(gates.failed()).toBeNull();
    expect(await gates.gate.prove("data", {})).toEqual({ kind: "failed", reason: "gate-unsupported" });
    expect(gates.failed()).toBe("app-attest");
    expect(await gates.fallback?.prove("data", { work: { bits: 30, parts: 16 } })).toEqual({ kind: "failed", reason: "gate-failed" });
    expect(gates.failed()).toBe("open");
    expect([gates.gate.kind, gates.fallback?.kind]).toEqual(["app-attest", "open"]);
    expect(tracedGates(openCreation(platform, async () => undefined)).fallback).toBeUndefined();
  });
});
