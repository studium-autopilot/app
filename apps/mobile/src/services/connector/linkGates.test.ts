/**
 * Android's link through its gates (`linkGates.ts`) against a scripted server: `android-key` first, and `open` once, with one more
 * challenge, exactly when the keystore is unsupported, the server has `android-key` off or refuses its chain; every other refusal,
 * no answer and the keystore's own failure end the try as they are. The proof is the real one (`androidKeyProof`: the gate and
 * `open`'s work), only the keystore and the server are stand-ins.
 */
import { createLinkClient, type AppHttpRequest } from "@studium-autopilot/connector/client";
import type { KeyAttestation } from "@studium-autopilot/relay";
import { describe, expect, it } from "vitest";
import { androidKeyProof } from "../../native/androidKeyProof";
import { relayPlatformForTests as platform } from "../relay/testing/relayWorld";
import { linkThroughGates } from "./linkGates";

const ORIGIN = "https://mcp.studium-autopilot.de";
const CREATED = { link_id: "AAAAAAAAAAAAAAAAAAAAAA", code: "K7QM-4XPA-01", code_expires_at: 1, connector_url: `${ORIGIN}/mcp`, max_connections: 3 };
const WORK = { bits: 4, parts: 2 };

type Answer = { status: number; body: unknown } | null;
/** What the server answers each step, by the proof's kind; unnamed steps succeed. */
type Script = Partial<Record<`${"challenge" | "link"} ${string}`, Answer>>;

function server(script: Script) {
  const steps: string[] = [];
  const bodies: Record<string, unknown>[] = [];
  const http = async (request: AppHttpRequest) => {
    const body = JSON.parse(request.body as string) as Record<string, unknown>;
    bodies.push(body);
    const kind = (request.url.endsWith("/challenge") ? body.kind : (body.attestation as Record<string, unknown>).kind) as string;
    const step = `${request.url.endsWith("/challenge") ? "challenge" : "link"} ${kind}` as const;
    steps.push(step);
    const scripted = step in script ? script[step] : step.startsWith("challenge") ? { status: 200, body: { challenge: "c.1.m", expires_at: 1, ...(kind === "open" ? { work: WORK } : {}) } } : { status: 201, body: CREATED };
    return scripted === null || scripted === undefined ? null : { status: scripted.status, body: JSON.stringify(scripted.body), retryAfter: null };
  };
  return { client: createLinkClient(ORIGIN, http), steps, bodies };
}

const keys = (answer: KeyAttestation | "unsupported-binary") => ({
  supported: () => answer !== "unsupported-binary",
  attest: async () => (answer === "unsupported-binary" ? ({ kind: "unsupported" } as const) : answer),
});
const CHAIN: KeyAttestation = { kind: "ok", chain: ["bGVhZg==", "Y2E=", "cm9vdA=="] };
const refused = (status: number, error: string): Answer => ({ status, body: { error } });

async function link(script: Script, answer: KeyAttestation | "unsupported-binary" = CHAIN) {
  const world = server(script);
  const made = await linkThroughGates(world.client, androidKeyProof(platform, keys(answer), async () => undefined), new Uint8Array(32), "secret");
  return { made, steps: world.steps, bodies: world.bodies };
}

const FALLBACK = ["challenge android-key", "challenge open", "link open"];

describe("an Android links through android-key, else once through open", () => {
  it("links with its chain where the server takes it, sending the kind, the challenge and the chain", async () => {
    const { made, steps, bodies } = await link({});
    expect(made).toMatchObject({ kind: "made", created: { linkId: CREATED.link_id } });
    expect(steps).toEqual(["challenge android-key", "link android-key"]);
    expect(bodies[1]?.attestation).toEqual({ kind: "android-key", challenge: "c.1.m", chain: CHAIN.chain });
  });

  it("moves on to open once, with one more challenge, when android-key is unsupported, off or refused", async () => {
    expect((await link({}, { kind: "unsupported" })).steps).toEqual(FALLBACK);
    expect((await link({ "challenge android-key": refused(403, "android_key_off") })).steps).toEqual(["challenge android-key", "challenge open", "link open"]);
    expect((await link({ "link android-key": refused(403, "android_key_off") })).steps).toEqual(["challenge android-key", "link android-key", ...FALLBACK.slice(1)]);
    const notVerified = await link({ "link android-key": refused(403, "device_not_verified") });
    expect(notVerified.steps).toEqual(["challenge android-key", "link android-key", "challenge open", "link open"]);
    expect(notVerified.made.kind).toBe("made");
    // The work solves the server's terms over the open challenge's client data.
    expect((notVerified.bodies[3]?.attestation as { work: number[] }).work).toHaveLength(WORK.parts);
    // A binary without the module asks for open alone.
    expect((await link({}, "unsupported-binary")).steps).toEqual(["challenge open", "link open"]);
  });

  it("ends the try at every other refusal, at no answer and when the keystore fails, as it is", async () => {
    const cases: [Script, string, string[]][] = [
      [{ "link android-key": refused(403, "challenge_expired") }, "expired", ["challenge android-key", "link android-key"]],
      [{ "link android-key": refused(409, "challenge_used") }, "used", ["challenge android-key", "link android-key"]],
      [{ "link android-key": refused(503, "links_today") }, "today", ["challenge android-key", "link android-key"]],
      [{ "link android-key": refused(503, "connector_full") }, "full", ["challenge android-key", "link android-key"]],
      [{ "link android-key": refused(400, "invalid_request") }, "refused", ["challenge android-key", "link android-key"]],
      [{ "link android-key": refused(403, "open_off") }, "gate-off", ["challenge android-key", "link android-key"]],
      [{ "challenge android-key": refused(403, "app_attest_off") }, "gate-off", ["challenge android-key"]],
      [{ "challenge android-key": null }, "offline", ["challenge android-key"]],
      [{ "link android-key": null }, "offline", ["challenge android-key", "link android-key"]],
    ];
    for (const [script, reason, steps] of cases) {
      const tried = await link(script);
      expect(tried.made, reason).toMatchObject({ kind: "failed", reason });
      expect(tried.steps, reason).toEqual(steps);
    }
    const keystore = await link({}, { kind: "failed" });
    expect(keystore.made).toMatchObject({ kind: "failed", reason: "other-attest" });
    expect(keystore.steps).toEqual(["challenge android-key"]);
  });

  it("with open off too, says the gate is off and links nothing; open refused is final", async () => {
    const off = await link({ "challenge android-key": refused(403, "android_key_off"), "challenge open": refused(403, "open_off") });
    expect(off.made).toMatchObject({ kind: "failed", reason: "gate-off" });
    expect(off.steps).toEqual(["challenge android-key", "challenge open"]);
    const twice = await link({ "link android-key": refused(403, "device_not_verified"), "link open": refused(403, "device_not_verified") });
    expect(twice.made).toMatchObject({ kind: "failed", reason: "not-verified" });
    expect(twice.steps).toEqual(["challenge android-key", "link android-key", "challenge open", "link open"]);
  });

  it("refuses work past what a phone finishes in time without trying it", async () => {
    const tooMuch = await link({ "challenge android-key": refused(403, "android_key_off"), "challenge open": { status: 200, body: { challenge: "c.1.m", expires_at: 1, work: { bits: 30, parts: 16 } } } });
    expect(tooMuch.made).toMatchObject({ kind: "failed", reason: "work" });
    expect(tooMuch.steps).toEqual(["challenge android-key", "challenge open"]);
  });
});
