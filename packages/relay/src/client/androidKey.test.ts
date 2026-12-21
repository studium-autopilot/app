import {
  androidKeyAttester,
  webPlatform,
  type AndroidKeyConfig,
  type StatusSource,
  type WebGlobals,
} from "@studium-autopilot/connector";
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
const server = webPlatform(globalThis as unknown as WebGlobals);
const listChecked: StatusSource = { current: async (now) => ({ revoked: new Set<string>(), checkedAt: now }) };

const keystore =
  (ca: AndroidAuthority, flip?: number) =>
  async (hash: Uint8Array): Promise<KeyAttestation> => {
    const challenge = hash.slice();
    if (flip !== undefined) challenge[flip]! ^= 1;
    return {
      kind: "ok",
      chain: await androidChain(ca, { challenge, packageName: APP, digest: DIGEST, now: FAKE_START }),
    };
  };

describe("gate android-key on the device", () => {
  it("creates a space and verifies link clientData with a valid chain, and refuses a tampered challenge", async () => {
    const ca = await androidAuthority(FAKE_START);
    const config: AndroidKeyConfig = {
      packageName: APP,
      signingCertDigests: new Set([base64url(DIGEST)]),
      roots: new Set([ca.rootPin]),
    };
    const attester = androidKeyAttester(server, config, listChecked);
    const world = await clientWorld([attestedGate({ platform: server, clock: { now: () => FAKE_START }, attester })]);

    expect(await createSpace(world.device(), androidKeyCreation(platform, keystore(ca)))).toMatchObject({
      kind: "created",
    });
    const refused = await createSpace(world.device(), androidKeyCreation(platform, keystore(ca, 0)));
    expect(refused).toMatchObject({ kind: "failed", reason: "proof" });

    const clientData = linkClientData("challenge.1.mac", "upload-secret");
    const ok = await androidKeyCreation(platform, keystore(ca)).prove(clientData, {});
    expect(ok.kind === "proof" && (await attester.verify(ok.proof, clientData, FAKE_START))).toEqual({ ok: true });
    const off = await androidKeyCreation(platform, keystore(ca, 7)).prove(clientData, {});
    expect(off.kind === "proof" && (await attester.verify(off.proof, clientData, FAKE_START))).toEqual({
      ok: false,
      reason: "challenge",
    });
  });
});
