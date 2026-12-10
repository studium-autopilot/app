/**
 * The creation gate `app-attest` (design §3b): an App Attest attestation over the relay's challenge, which names the space, and
 * the hash of the device's token, checked by the connector's verifier against an authority of the test's own. One proof makes one
 * space: the same challenge again is 409 `challenge_used`. An attestation made for another token, a challenge of another kind,
 * or a development key where production is required, makes none.
 */
import { describe, expect, it } from "vitest";
import { webPlatform, type WebGlobals } from "@studium-autopilot/connector";
import { spaceClientData } from "@studium-autopilot/relay";
import { appAttestGate, inviteGate } from "@studium-autopilot/relay/server";
import { FAKE_INVITE, FAKE_ORIGIN, FAKE_START, fakeRelay, listFiles, newToken } from "@studium-autopilot/relay/testing";
import { attestation, authority } from "../../../packages/connector/src/attest/testing";

const platform = webPlatform(globalThis as unknown as WebGlobals);
const APP_ID = "ABCDE12345.de.example.relay";

describe("creating a space with App Attest", () => {
  it("makes one space per challenge, bound to the token the attestation names", async () => {
    const ca = await authority(FAKE_START);
    const config = { appId: APP_ID, development: false, root: ca.root };
    const fake = await fakeRelay({ gates: [appAttestGate({ platform, clock: { now: () => FAKE_START }, config }), inviteGate({ platform, invite: FAKE_INVITE })] });
    const post = (path: string, body: unknown) => fake.fetch(`${FAKE_ORIGIN}${path}`, { method: "POST", body: JSON.stringify(body) });
    const challengeOf = async (kind: string) => ((await (await post("/v1/sync/challenge", { kind })).json()) as { challenge: string }).challenge;
    const proofFor = async (challenge: string, token: string, aaguid?: string) => {
      const clientDataHash = await platform.crypto.sha256(platform.utf8Encode(await spaceClientData(platform, challenge, token)));
      const made = await attestation(ca, { appId: APP_ID, clientDataHash, now: FAKE_START, ...(aaguid ? { aaguid } : {}) });
      return { kind: "app-attest", key_id: Buffer.from(made.keyId).toString("base64"), object: Buffer.from(made.object).toString("base64") };
    };
    const answer = async (response: Response) => ({ status: response.status, body: (await response.json()) as Record<string, unknown> });

    const challenge = await challengeOf("app-attest");
    const token = newToken();
    const proof = await proofFor(challenge, token);
    const made = await answer(await post("/v1/sync/space", { challenge, token, proof }));
    expect(made).toEqual({ status: 201, body: { space: challenge.split(".")[0], slot: expect.any(String) } });
    const member = { space: made.body.space as string, slot: made.body.slot as string, token, authorization: `Bearer ${made.body.space}.${made.body.slot}.${token}` };
    expect((await listFiles(fake.fetch, FAKE_ORIGIN, member)).status).toBe(200);
    expect(await answer(await post("/v1/sync/space", { challenge, token, proof }))).toEqual({ status: 409, body: { error: "challenge_used" } });

    const other = await challengeOf("app-attest");
    expect(await answer(await post("/v1/sync/space", { challenge: other, token: newToken(), proof: await proofFor(other, newToken()) }))).toEqual({ status: 403, body: { error: "proof_refused" } });
    const development = await challengeOf("app-attest");
    const devToken = newToken();
    const devProof = await proofFor(development, devToken, "appattestdevelop");
    expect(await answer(await post("/v1/sync/space", { challenge: development, token: devToken, proof: devProof }))).toEqual({ status: 403, body: { error: "proof_refused" } });
    const invited = await challengeOf("invite");
    const crossToken = newToken();
    expect(await answer(await post("/v1/sync/space", { challenge: invited, token: crossToken, proof: await proofFor(invited, crossToken) }))).toEqual({ status: 403, body: { error: "gate_off" } });
    expect(fake.logs.filter((line) => line.relay === "space_refused").map((line) => line.reason)).toEqual(["nonce", "environment"]);
  });

  it("offers no challenge for a gate that is off", async () => {
    const fake = await fakeRelay({ gates: [inviteGate({ platform, invite: FAKE_INVITE })] });
    const response = await fake.fetch(`${FAKE_ORIGIN}/v1/sync/challenge`, { method: "POST", body: JSON.stringify({ kind: "app-attest" }) });
    expect([response.status, await response.json()]).toEqual([403, { error: "gate_off" }]);
  });
});
