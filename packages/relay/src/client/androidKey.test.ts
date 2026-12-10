/**
 * Gate `android-key` on the device against the server's own attester (`androidKeyAttester`, the one the link gate and the relay's
 * creation both take), with chains of a test authority whose root the attester pins in place of Google's: the device's chain over
 * SHA-256 of the gate's client data starts a space and is a link's proof the attester accepts; a chain whose challenge is one byte
 * off is refused at both.
 */
import { androidKeyAttester, webPlatform, type AndroidKeyConfig, type StatusSource, type WebGlobals } from "@studium-autopilot/connector";
import { base64url, linkClientData } from "@studium-autopilot/connector/client";
import { describe, expect, it } from "vitest";
import { androidAuthority, androidChain, type AndroidAuthority } from "../../../connector/src/attest/testing";
import { attestedGate } from "../server";
import { FAKE_START } from "../testing/fake";
import { androidKeyCreation, type KeyAttestation } from "./androidKey";
import { createSpace } from "./create";
import { clientWorld, platform } from "./testing/clientWorld";

const APP = "io.github.pdotwalt.studiumautopilot";
const DIGEST = new Uint8Array(32).fill(0x5a);
/** The server's platform (the Worker's WebCrypto), which the attester takes. */
const server = webPlatform(globalThis as unknown as WebGlobals);
const listChecked: StatusSource = { current: async (now) => ({ revoked: new Set<string>(), checkedAt: now }) };

/** The phone's keystore as the native module answers: a chain over `hash`, its challenge changed in byte `flip` when given. */
const keystore =
  (ca: AndroidAuthority, flip?: number) =>
  async (hash: Uint8Array): Promise<KeyAttestation> => {
    const challenge = hash.slice();
    if (flip !== undefined) challenge[flip]! ^= 1;
    return { kind: "ok", chain: await androidChain(ca, { challenge, packageName: APP, digest: DIGEST, now: FAKE_START }) };
  };

async function setup() {
  const ca = await androidAuthority(FAKE_START);
  const config: AndroidKeyConfig = { packageName: APP, signingCertDigests: new Set([base64url(DIGEST)]), roots: new Set([ca.rootPin]) };
  const attester = androidKeyAttester(server, config, listChecked);
  const world = await clientWorld([attestedGate({ platform: server, clock: { now: () => FAKE_START }, attester })]);
  return { ca, attester, world };
}

describe("gate android-key on the device", () => {
  it("starts a space with a chain over the space's client data, and not with one over a challenge a byte off", async () => {
    const { ca, world } = await setup();
    expect(await createSpace(world.device(), androidKeyCreation(platform, keystore(ca)))).toMatchObject({ kind: "created" });
    const proof = JSON.parse(world.sent.find((request) => request.path === "space")?.body as string) as { proof: Record<string, unknown> };
    expect(Object.keys(proof.proof).sort()).toEqual(["chain", "kind"]);
    expect(proof.proof.kind).toBe("android-key");
    for (const flip of [0, 31]) {
      const refused = await createSpace(world.device(), androidKeyCreation(platform, keystore(ca, flip)));
      expect(refused).toMatchObject({ kind: "failed", reason: "proof" });
      expect(refused.kind === "failed" && refused.answer?.status).toBe(403);
    }
  });

  it("gives a link's proof over the link's client data that the link gate's attester takes, and not a byte off", async () => {
    const { ca, attester } = await setup();
    const clientData = linkClientData("challenge.1.mac", "upload-secret");
    const made = await androidKeyCreation(platform, keystore(ca)).prove(clientData, {});
    if (made.kind !== "proof") throw new Error(made.reason);
    expect(await attester.verify(made.proof, clientData, FAKE_START)).toEqual({ ok: true });
    const off = await androidKeyCreation(platform, keystore(ca, 7)).prove(clientData, {});
    if (off.kind !== "proof") throw new Error(off.reason);
    expect(await attester.verify(off.proof, clientData, FAKE_START)).toEqual({ ok: false, reason: "challenge" });
  });

  it("says when this device can't attest, or its keystore failed", async () => {
    const none = await androidKeyCreation(platform, async () => ({ kind: "unsupported" })).prove("data", {});
    expect(none).toEqual({ kind: "failed", reason: "gate-unsupported" });
    const failed = await androidKeyCreation(platform, async () => ({ kind: "failed" })).prove("data", {});
    expect(failed).toEqual({ kind: "failed", reason: "gate-failed" });
  });
});
