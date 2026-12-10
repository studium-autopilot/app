/**
 * The deletion of a relay device an earlier install left in the Keychain (`SyncBackend.cleanUp`, docs/sync.md › Backend › The
 * relay): which answers mean the server no longer has it, and the pauses it obeys, scripted here as docs/relay.md lists them.
 */
import { MAX_PAUSE_MS, type SpaceSecret } from "@studium-autopilot/relay";
import { describe, expect, it } from "vitest";
import { base64url } from "@studium-autopilot/connector/client";
import { memorySecretStore } from "../../native/credentials";
import type { RelayHttp, RelayHttpRequest } from "../../native/relayHttp";
import { relayKeychain } from "./keychain";
import { relayBackend } from "./relayBackend";
import { relayPlatformForTests } from "./testing/relayWorld";

const T0 = Date.UTC(2026, 11, 2, 12);
const LEFT: SpaceSecret = { space: "space-1", slot: "slot-1", token: base64url(new Uint8Array(32).fill(7)), key: new Uint8Array(32).fill(3) };

type Scripted = { status: number; body?: unknown; headers?: Record<string, string> } | null;

/** A backend with a device an earlier install left to delete, whose relay answers every request as `answer` says. */
async function leftover(answer: (request: RelayHttpRequest) => Scripted) {
  let now = T0;
  const secrets = memorySecretStore();
  const keychain = relayKeychain(secrets);
  await keychain.saveSpace(LEFT);
  await keychain.markForDeletion();
  const sent: RelayHttpRequest[] = [];
  const http: RelayHttp = async (request) => {
    sent.push(request);
    const scripted = answer(request);
    if (!scripted) return null;
    const { status, body, headers = {} } = scripted;
    return { status, header: (name) => headers[name] ?? null, body: new TextEncoder().encode(body === undefined ? "" : JSON.stringify(body)) };
  };
  const make = () => relayBackend({ http, platform: relayPlatformForTests, secrets, clock: { now: () => now } });
  return { backend: make(), make, keychain, secrets, sent, advance: (ms: number) => void (now += ms) };
}

describe("the deletion of a device an earlier install left", () => {
  it.each([
    ["204 deleted", { status: 204 }, true],
    ["401 its credential no longer known (removed, or its space deleted)", { status: 401, body: { error: "removed" } }, true],
    ["404 no_device (its slot gone before)", { status: 404, body: { error: "no_device" } }, true],
    ["404 not_found (the relay switched off answers every path so)", { status: 404, body: { error: "not_found" } }, false],
    ["404 without a body", { status: 404 }, false],
    ["500", { status: 500 }, false],
    ["no answer (offline, past its time)", null, false],
  ] as const)("%s", async (_, answer, deleted) => {
    const { backend, keychain, sent } = await leftover(() => answer);
    await backend.cleanUp?.();
    expect(sent.map((request) => `${request.method} ${request.path}`)).toEqual([`DELETE devices/${LEFT.slot}`]);
    expect(await keychain.pendingDeletions()).toEqual(deleted ? [] : [{ space: LEFT.space, slot: LEFT.slot, token: LEFT.token }]);
  });
});

describe("deletions without an answer", () => {
  it("stop at the first: the relay out of reach, the others wait for the next time instead of each its full time", async () => {
    const { backend, keychain, sent } = await leftover(() => null);
    await keychain.saveSpace({ ...LEFT, space: "space-2", slot: "slot-2" });
    await keychain.markForDeletion();
    expect(await keychain.pendingDeletions()).toHaveLength(2);
    await backend.cleanUp?.();
    expect([sent.length, (await keychain.pendingDeletions()).length]).toEqual([1, 2]);
  });
});

describe("a pause the relay asks of a deletion", () => {
  it.each([
    ["503 step 3 (the relay off)", { status: 503, body: { error: "relay_paused" }, headers: { "retry-after": "600" } }],
    ["429 the device's requests for the day", { status: 429, body: { error: "device_requests", max: 400 }, headers: { "retry-after": "600" } }],
  ] as const)("%s: no deletion goes until its retry-after, across a restart too", async (_, answer) => {
    const { backend, make, keychain, sent, advance } = await leftover(() => answer);
    for (let i = 0; i < 3; i++) await backend.cleanUp?.();
    await make().cleanUp?.();
    expect(sent).toHaveLength(1);
    advance(600_000);
    await backend.cleanUp?.();
    expect([sent.length, await keychain.pendingDeletions()]).toEqual([2, [{ space: LEFT.space, slot: LEFT.slot, token: LEFT.token }]]);
  });

  it("is never longer than a day, as the sync's: one stored further ahead (a clock set back) has ended", async () => {
    const { backend, keychain, sent } = await leftover(() => ({ status: 503, body: { error: "relay_paused" } }));
    await keychain.pauseDeletions(T0 + 3 * MAX_PAUSE_MS);
    await backend.cleanUp?.();
    expect(sent).toHaveLength(1);
  });

  it("nor goes one while the device's own space is paused", async () => {
    const { backend, keychain, sent } = await leftover(() => ({ status: 204 }));
    const live = { ...LEFT, slot: "slot-2" };
    await keychain.saveSpace(live);
    await keychain.saveStanding(live, { pausedUntil: T0 + 600_000, writesPausedUntil: null, removed: false });
    await backend.cleanUp?.();
    expect(sent).toEqual([]);
  });
});
