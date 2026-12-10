/**
 * The reviewer's leak search over the setup channels (R5b review): every keeper channel the page can call, answered by the server
 * with each refusal a device can meet (the brake's steps, a device's and a space's day, a removal, a server error, a body that
 * isn't JSON), and a join whose vault refuses to keep the space: no answer and no rejection the page reads carries S, T or a code
 * but the one issue-code returns. The same for a new space (`relay:create`, through `open`), refused at its challenge or at its
 * creation, also by the refusals only a creation meets, and kept by a vault that refuses it.
 */
import { noCreation } from "@studium-autopilot/relay";
import { describe, expect, it } from "vitest";
import { memorySecretStore } from "../../../../mobile/src/native/credentials";
import type { RelayHttp, RelayHttpAnswer } from "../../../../mobile/src/native/relayHttp";
import { relayHttp } from "../../../../mobile/src/native/relayHttp";
import { relayKeeper } from "../../../../mobile/src/services/relay/keeper";
import { relayKeychain } from "../../../../mobile/src/services/relay/keychain";
import { holdsSecret, tokenSecrets } from "../../../../mobile/src/services/relay/testing/leaks";
import { relayPlatformForTests, relayWorld } from "../../../../mobile/src/services/relay/testing/relayWorld";
import { CHANNELS } from "../../channels";
import { mainRelayHttp } from "./http";
import { mainPc, memoryVault } from "./testing/mainPc";
import { FAKE_ORIGIN } from "@studium-autopilot/relay/testing";
import { RELAY_ORIGIN } from "../../../../mobile/src/services/relay/relayBackend";

const answer = (status: number, body: string, headers: Record<string, string> = {}): RelayHttpAnswer => ({
  status,
  header: (name) => headers[name.toLowerCase()] ?? null,
  body: new TextEncoder().encode(body),
});

const REFUSALS: [string, RelayHttpAnswer][] = [
  ["brake 1", answer(503, JSON.stringify({ error: "relay_full", scope: "new_devices" }), { "retry-after": "60" })],
  ["brake 2", answer(503, JSON.stringify({ error: "relay_paused", scope: "writes" }), { "retry-after": "60" })],
  ["brake 3", answer(503, JSON.stringify({ error: "relay_paused" }), { "retry-after": "60" })],
  ["device day", answer(429, JSON.stringify({ error: "device_requests" }), { "retry-after": "60" })],
  ["joins today", answer(429, JSON.stringify({ error: "joins_today" }), { "retry-after": "60" })],
  ["removed", answer(401, JSON.stringify({ error: "removed" }))],
  ["server", answer(500, "<html>Internal error</html>")],
  ["not json", answer(200, "{not json")],
];

describe("the relay's setup channels under every refusal (reviewer's leak search)", () => {
  it("answer and reject without S, T or a code but issue-code's own", async () => {
    const world = await relayWorld();
    const phoneSecrets = memorySecretStore();
    await world.connect(phoneSecrets);
    const phoneKeeper = relayKeeper({ http: relayHttp(world.fake.origin, world.fetch()), platform: relayPlatformForTests, secrets: phoneSecrets, clock: world.clock, creation: noCreation("unsupported"), onError: (error) => void world.errors.push(error) });
    const codeOf = async () => {
      const issued = await phoneKeeper.issueCode("iPhone");
      if (issued.kind !== "code") throw new Error(issued.reason);
      return issued.code;
    };

    // Requests go to the fake unless `refusal` is set: then that answer comes back for every request.
    let refusal: RelayHttpAnswer | null = null;
    const toFake = mainRelayHttp(async (url, init) => (await world.fetch()(url.replace(RELAY_ORIGIN, FAKE_ORIGIN), init as never)) as unknown as Response);
    const http: RelayHttp = async (request) => refusal ?? toFake(request);
    const vault = memoryVault();
    const pc = mainPc(world, { vault, http });
    const seen: string[] = [];
    const call = async (channel: string, ...args: unknown[]) => {
      try {
        seen.push(JSON.stringify(await pc.call(channel, ...args), (_k, v: unknown) => (v instanceof Uint8Array ? Array.from(v) : v)));
      } catch (error) {
        seen.push(String(error), (error as Error).stack ?? "");
      }
    };

    // A join whose vault refuses to keep the space, then one under each refusal, then one that works.
    const typedCodes: string[] = [];
    const refusingSet = vault.set;
    vault.set = async (key, value) => (key === "relay.space" ? Promise.reject(new Error(`EPERM: operation not permitted, rename '${key}'`)) : refusingSet(key, value));
    typedCodes.push(await codeOf());
    await call(CHANNELS.relayJoin, typedCodes.at(-1), "Windows-PC", false, 1);
    vault.set = refusingSet;
    for (const [, refused] of REFUSALS) {
      typedCodes.push(await codeOf());
      refusal = refused;
      await call(CHANNELS.relayJoin, typedCodes.at(-1), "Windows-PC", false, 1);
      refusal = null;
    }
    typedCodes.push(await codeOf());
    await call(CHANNELS.relayJoin, typedCodes.at(-1), "Windows-PC", false, 1);
    const space = await relayKeychain(vault).space();
    if (!space) throw new Error("the join kept no space");

    // Every other setup channel under each refusal; the standing a refusal leaves is cleared between them.
    const issued: string[] = [];
    for (const [, refused] of REFUSALS) {
      for (const [channel, ...args] of [
        [CHANNELS.relayIssueCode, "Windows-PC"],
        [CHANNELS.relayMembers, null],
        [CHANNELS.relayMembers, 3],
        [CHANNELS.relayRemove, "nosuchslot01"],
        [CHANNELS.relayDeletionsWaiting],
        [CHANNELS.relayDeleteSpace],
      ] as [string, ...unknown[]][]) {
        refusal = refused;
        await call(channel, ...args);
        refusal = null;
        // A removal or a deletion the server answered drops the space; the next channel starts from it again.
        await relayKeychain(vault).saveSpace(space);
        await vault.delete("relay.standing");
      }
    }
    const code = (await pc.call(CHANNELS.relayIssueCode, "Windows-PC")) as { kind: string; code?: string };
    if (code.code) issued.push(code.code);

    const text = seen.join("\n");
    expect(text).not.toBe("");
    expect(holdsSecret(text, space.key)).toBe(false);
    for (const secret of tokenSecrets(space.token)) expect(holdsSecret(text, secret)).toBe(false);
    for (const typed of [...typedCodes, ...issued]) {
      expect(holdsSecret(text, typed)).toBe(false);
      expect(holdsSecret(text, typed.replace(/ /g, ""))).toBe(false);
    }
  });

  it("relay:create answers and rejects without S or any T it sent, refused at the challenge or at the space", async () => {
    const world = await relayWorld();
    const CREATION_REFUSALS: [string, RelayHttpAnswer][] = [
      ...REFUSALS,
      ["open pool", answer(503, JSON.stringify({ error: "open_full", scope: "new_devices" }), { "retry-after": "60" })],
      ["gate off", answer(403, JSON.stringify({ error: "gate_off" }))],
      ["proof refused", answer(403, JSON.stringify({ error: "proof_refused" }))],
      ["challenge used", answer(409, JSON.stringify({ error: "challenge_used" }))],
      ["a malformed space", answer(201, JSON.stringify({ space: "x", slot: 3 }))],
    ];
    // Requests go to the fake unless `refusal` is set for their path (every path when `refusedAt` is null).
    let refusal: RelayHttpAnswer | null = null;
    let refusedAt: string | null = null;
    const tokens: string[] = [];
    const toFake = mainRelayHttp(async (url, init) => (await world.fetch()(url.replace(RELAY_ORIGIN, FAKE_ORIGIN), init as never)) as unknown as Response);
    const http: RelayHttp = async (request) => {
      if (request.path === "space" && typeof request.body === "string") tokens.push((JSON.parse(request.body) as { token: string }).token);
      return refusal && (refusedAt === null || request.path === refusedAt) ? refusal : toFake(request);
    };
    const vault = memoryVault();
    const pc = mainPc(world, { vault, http });
    const seen: string[] = [];
    const create = async () => {
      try {
        seen.push(JSON.stringify(await pc.call(CHANNELS.relayCreate, "Windows-PC", false, 1)));
      } catch (error) {
        seen.push(String(error), (error as Error).stack ?? "");
      }
    };

    for (const at of [null, "space"]) {
      for (const [, refused] of CREATION_REFUSALS) {
        [refusal, refusedAt] = [refused, at];
        await create();
        refusal = null;
        await vault.delete("relay.standing");
      }
    }
    const refusingSet = vault.set;
    vault.set = async (key, value) => (key === "relay.space" ? Promise.reject(new Error(`EPERM: operation not permitted, rename '${key}'`)) : refusingSet(key, value));
    await create();
    vault.set = refusingSet;
    await create();
    const space = await relayKeychain(vault).space();
    if (!space) throw new Error("the creation kept no space");

    const text = seen.join("\n");
    expect(tokens.length).toBeGreaterThan(CREATION_REFUSALS.length);
    expect(holdsSecret(text, space.key)).toBe(false);
    for (const token of [...tokens, space.token]) for (const secret of tokenSecrets(token)) expect(holdsSecret(text, secret)).toBe(false);
  }, 120_000);
});
