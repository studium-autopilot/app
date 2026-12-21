/**
 * How each of the relay's answers becomes the sync's (`SyncList`, `SyncRead`, `SyncWrite`), and what the backend keeps of a
 * refusal: the relay's answers scripted here as docs/relay.md lists them (the fake gives them for real in `relaySync.test.ts`).
 */
import { MAX_PAUSE_MS, type SpaceSecret } from "@studium-autopilot/relay";
import { describe, expect, it } from "vitest";
import { base64url } from "@studium-autopilot/connector/client";
import { memorySecretStore } from "../../native/credentials";
import type { RelayHttp, RelayHttpRequest } from "../../native/relayHttp";
import { relayKeychain } from "./keychain";
import { LIST_MS, MIN_READ_MS, relayBackend } from "./relayBackend";
import { relayPlatformForTests } from "./testing/relayWorld";

const T0 = Date.UTC(2026, 10, 16, 13, 0);
const SPACE: SpaceSecret = {
  space: "space-1",
  slot: "slot-1",
  token: base64url(new Uint8Array(32).fill(7)),
  key: new Uint8Array(32).fill(3),
};
const FILE = { device: "dphone0000001", name: "state.json", version: "1" };

type Scripted = { status: number; body?: unknown; headers?: Record<string, string> } | null;

/** A backend whose relay answers every request with `answer`, recording what was sent. */
async function scripted(answer: (request: RelayHttpRequest) => Scripted) {
  let now = T0;
  const secrets = memorySecretStore();
  await relayKeychain(secrets).saveSpace(SPACE);
  const sent: RelayHttpRequest[] = [];
  const http: RelayHttp = async (request) => {
    sent.push(request);
    const scriptedAnswer = answer(request);
    if (!scriptedAnswer) return null;
    const { status, body, headers = {} } = scriptedAnswer;
    const text = body === undefined ? "" : JSON.stringify(body);
    return { status, header: (name) => headers[name] ?? null, body: new TextEncoder().encode(text) };
  };
  const make = () => relayBackend({ http, platform: relayPlatformForTests, secrets, clock: { now: () => now } });
  return { backend: make(), make, sent, secrets, advance: (ms: number) => void (now += ms) };
}

const refusal = (status: number, error: string, extra: Record<string, unknown> = {}, retry?: string): Scripted => ({
  status,
  body: { error, ...extra },
  headers: retry === undefined ? {} : { "retry-after": retry },
});

describe("the relay's answers to a listing", () => {
  it.each([
    ["no answer (offline, past 15 s)", null, { kind: "unavailable", reason: "offline" }],
    ["401 removed", refusal(401, "removed"), { kind: "unavailable", reason: "removed" }],
    ["401 a token it doesn't take", refusal(401, "unauthorized"), { kind: "unavailable", reason: "removed" }],
    [
      "429 a device's requests for the day",
      refusal(429, "device_requests", { max: 400 }, "3600"),
      { kind: "unavailable", reason: "paused" },
    ],
    ["503 step 3 (off)", refusal(503, "relay_paused", {}, "600"), { kind: "unavailable", reason: "paused" }],
    ["503 not the relay's, without a time", { status: 503 }, { kind: "unavailable" }],
    ["404 (the relay switched off)", refusal(404, "not_found"), { kind: "unavailable" }],
    ["200 that isn't a listing", { status: 200, body: { files: "x" } }, { kind: "unavailable" }],
    ["304 to a full listing's request", { status: 304 }, { kind: "unavailable" }],
  ] as const)("%s", async (_, answer, expected) => {
    const { backend, sent } = await scripted(() => answer);
    expect(await backend.list(null)).toEqual(expected);
    expect(sent.map((request) => [request.method, request.path, request.timeoutMs])).toEqual([
      ["GET", "files", LIST_MS],
    ]);
  });

  it("asks with If-None-Match and the number it holds, and takes a 304 for that number as nothing changed", async () => {
    let etag = '"7"';
    const { backend, sent } = await scripted(() => ({ status: 304, headers: { etag } }));
    expect(await backend.list(7)).toEqual({ kind: "unchanged" });
    expect(sent[0]?.headers["if-none-match"]).toBe('"7"');
    expect(await backend.list(6)).toEqual({ kind: "unavailable" });
    // Cloudflare's edge may weaken the ETag.
    etag = 'W/"7"';
    expect(await backend.list(7)).toEqual({ kind: "unchanged" });
  });
});

describe("the relay's answers to an upload", () => {
  it.each([
    ["no answer (offline, past its time)", null, { kind: "failed" }],
    ["409 busy (another upload of this file runs)", refusal(409, "busy"), { kind: "failed" }],
    ["409 claim_lost", refusal(409, "claim_lost"), { kind: "failed" }],
    // Uploads only: the device still receives, which the problem `writes-paused` says (D628).
    [
      "429 the device's uploads for the day",
      refusal(429, "device_puts", { max: 40 }, "3600"),
      { kind: "writes-paused" },
    ],
    [
      "429 the space's uploads for the day",
      refusal(429, "space_puts", { max: 100 }, "3600"),
      { kind: "writes-paused" },
    ],
    ["503 step 2 (no writes)", refusal(503, "relay_paused", { scope: "writes" }, "600"), { kind: "writes-paused" }],
    ["503 step 3 (off)", refusal(503, "relay_paused", {}, "600"), { kind: "paused" }],
    [
      "429 the device's requests for the day",
      refusal(429, "device_requests", { max: 400 }, "3600"),
      { kind: "paused" },
    ],
    ["507 the space full", refusal(507, "space_full", { lone: true, max: 1_000_000 }), { kind: "full" }],
    ["507 the space's files", refusal(507, "too_many_files", { max: 400 }), { kind: "full" }],
    ["503 the relay's storage", refusal(503, "relay_storage_full", { scope: "writes" }), { kind: "full" }],
    ["413 a file over 4 MB", refusal(413, "too_large", { max: 4_000_000 }), { kind: "full" }],
    ["401 removed", refusal(401, "removed"), { kind: "removed" }],
    ["200 without its version", { status: 200, body: { version: 3 } }, { kind: "failed" }],
    [
      "200 with its version and list_seq",
      { status: 200, body: { version: 3, list_seq: 9 } },
      { kind: "ok", version: "3", seq: 9 },
    ],
  ] as const)("%s", async (_, answer, expected) => {
    const { backend, sent } = await scripted(() => answer);
    expect(await backend.write(FILE.device, FILE.name, "{}")).toEqual(expected);
    expect(sent.map((request) => request.method)).toEqual(["PUT"]);
  });

  it("says the space is full from the last upload's answer, without a request", async () => {
    let answer: Scripted = refusal(507, "space_full", { lone: true, max: 1_000_000 });
    const { backend, sent } = await scripted(() => answer);
    expect(await backend.full(FILE.device)).toBe(false);
    await backend.write(FILE.device, FILE.name, "{}");
    expect(await backend.full(FILE.device)).toBe(true);
    answer = { status: 200, body: { version: 3, list_seq: 9 } };
    await backend.write(FILE.device, FILE.name, "{}");
    expect([await backend.full(FILE.device), sent.length]).toEqual([false, 2]);
  });

  it("forgets the last upload's answer once it holds another space", async () => {
    const { backend, secrets } = await scripted(() => refusal(507, "space_full", { lone: true, max: 1_000_000 }));
    await backend.write(FILE.device, FILE.name, "{}");
    expect(await backend.full(FILE.device)).toBe(true);
    await relayKeychain(secrets).saveSpace({ ...SPACE, space: "space-2", key: new Uint8Array(32).fill(4) });
    await backend.availability();
    expect(await backend.full(FILE.device)).toBe(false);
  });
});

describe("the relay's answers to a read", () => {
  it.each([
    ["no answer (offline, past its time)", null, { kind: "pending" }],
    ["404 (gone since the listing)", refusal(404, "no_file"), { kind: "missing" }],
    // Says nothing of the file: as missing, the device would take its own file for gone and stop writing it.
    ["404 not_found (the relay switched off)", refusal(404, "not_found"), { kind: "pending" }],
    ["404 without a body", { status: 404 }, { kind: "pending" }],
    ["503 step 3", refusal(503, "relay_paused", {}, "600"), { kind: "refused", reason: "paused" }],
    ["429 a device's rows read", refusal(429, "device_rows_read", {}, "600"), { kind: "refused", reason: "paused" }],
    ["503 not the relay's, without a time", { status: 503 }, { kind: "pending" }],
    ["401 removed", refusal(401, "removed"), { kind: "refused", reason: "removed" }],
    [
      "200 with bytes whose first byte is no envelope this app knows (a newer app's)",
      { status: 200, body: "not sealed" },
      { kind: "newer" },
    ],
  ] as const)("%s", async (_, answer, expected) => {
    const { backend } = await scripted(() => answer);
    expect(await backend.read(FILE, 20_000)).toEqual(expected);
  });

  it("waits at most what the sync gives, and sends nothing with less time than a read takes", async () => {
    const { backend, sent } = await scripted(() => null);
    await backend.read(FILE, 20_000);
    await backend.read(FILE, 5_000);
    expect(await backend.read(FILE, MIN_READ_MS - 1)).toEqual({ kind: "pending" });
    expect(sent.map((request) => request.timeoutMs)).toEqual([20_000, 5_000]);
  });
});

describe("a refusal obeyed for its scope until its retry-after", () => {
  it("every request paused: nothing is sent, across a restart too, until the time has passed", async () => {
    let answer: Scripted = refusal(503, "relay_paused", {}, "600");
    const { backend, make, sent, advance } = await scripted(() => answer);
    await backend.list(null);
    const restarted = make();
    for (const one of [backend, restarted]) {
      expect(await one.availability()).toEqual({ kind: "unavailable", reason: "paused" });
      expect(await one.list(null)).toEqual({ kind: "unavailable", reason: "paused" });
      expect(await one.read(FILE, 20_000)).toEqual({ kind: "refused", reason: "paused" });
      expect(await one.write(FILE.device, FILE.name, "{}")).toEqual({ kind: "paused" });
    }
    expect(sent).toHaveLength(1);
    advance(600_000);
    answer = { status: 304 };
    expect(await restarted.availability()).toEqual({ kind: "ready", account: "space-1" });
    expect(await restarted.list(4)).toEqual({ kind: "unchanged" });
    expect(sent).toHaveLength(2);
  });

  it("uploads paused: lists and reads still go, so the device receives; an upload waits without a request", async () => {
    let answer: Scripted = refusal(503, "relay_paused", { scope: "writes" }, "600");
    const { backend, sent } = await scripted(() => answer);
    expect(await backend.write(FILE.device, FILE.name, "{}")).toEqual({ kind: "writes-paused" });
    answer = { status: 304 };
    expect(await backend.availability()).toEqual({ kind: "ready", account: "space-1" });
    expect(await backend.list(4)).toEqual({ kind: "unchanged" });
    answer = refusal(404, "no_file");
    expect(await backend.read(FILE, 20_000)).toEqual({ kind: "missing" });
    expect(await backend.write(FILE.device, FILE.name, "{}")).toEqual({ kind: "writes-paused" });
    expect(sent.map((request) => request.method)).toEqual(["PUT", "GET", "GET"]);
  });

  it("is never longer than a day: a longer retry-after is cut, and one stored further ahead (a clock set back) has ended", async () => {
    const { backend, sent, advance, secrets } = await scripted(() =>
      refusal(503, "relay_paused", {}, String(10 * 86_400)),
    );
    await backend.list(null);
    expect((await relayKeychain(secrets).standing(SPACE)).pausedUntil).toBe(T0 + MAX_PAUSE_MS);
    advance(MAX_PAUSE_MS);
    await backend.list(null);
    await relayKeychain(secrets).saveStanding(SPACE, {
      pausedUntil: T0 + 3 * MAX_PAUSE_MS,
      writesPausedUntil: null,
      removed: false,
    });
    await backend.list(null);
    expect(sent).toHaveLength(3);
  });

  it("a device the server no longer knows sends nothing more; a new credential starts without what was said of the old", async () => {
    const { backend, sent, secrets } = await scripted(() => refusal(401, "removed"));
    await backend.list(null);
    expect(await backend.availability()).toEqual({ kind: "unavailable", reason: "removed" });
    expect([
      await backend.list(null),
      await backend.write(FILE.device, FILE.name, "{}"),
      await backend.read(FILE, 20_000),
    ]).toEqual([
      { kind: "unavailable", reason: "removed" },
      { kind: "removed" },
      { kind: "refused", reason: "removed" },
    ]);
    expect(sent).toHaveLength(1);
    await relayKeychain(secrets).saveSpace({ ...SPACE, slot: "slot-2" });
    expect(await backend.availability()).toEqual({ kind: "ready", account: "space-1" });
  });

  it("without the Keychain's item (a restored device) is `no-key`, and nothing is sent", async () => {
    const { backend, sent, secrets } = await scripted(() => ({ status: 304 }));
    await secrets.delete("relay.space");
    expect([await backend.availability(), await backend.list(null)]).toEqual([
      { kind: "unavailable", reason: "no-key" },
      { kind: "unavailable", reason: "no-key" },
    ]);
    expect(sent).toEqual([]);
  });
});
