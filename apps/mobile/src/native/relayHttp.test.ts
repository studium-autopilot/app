import { afterEach, describe, expect, it, vi } from "vitest";
import { MAX_RELAY_REQUEST_MS, relayHttp, type RelayBodyStream, type RelayFetch } from "./relayHttp";

const ORIGIN = "https://mcp.studium-autopilot.de";
const PATH_ID = "AAAAAAAAAAAAAAAAAAAAAA";

type Answer = Partial<Awaited<ReturnType<RelayFetch>>>;

function recording(answer: Answer | Error | "never" = {}) {
  const calls: { url: string; init: Parameters<RelayFetch>[1] }[] = [];
  const send: RelayFetch = (url, init) => {
    calls.push({ url, init });
    if (answer === "never") return new Promise(() => undefined);
    if (answer instanceof Error) return Promise.reject(answer);
    return Promise.resolve({
      status: 200,
      url,
      headers: { get: () => null },
      arrayBuffer: async () => new TextEncoder().encode("{}").buffer,
      ...answer,
    });
  };
  return { calls, send };
}

const get = (path: string, timeoutMs = 15_000) => ({
  method: "GET" as const,
  path,
  headers: { authorization: "Bearer s.d.t" },
  timeoutMs,
});

afterEach(() => void vi.useRealTimers());

describe("relayHttp", () => {
  it("sends only to the relay's routes below /v1/sync/, without cookies and without following a redirect", async () => {
    const { calls, send } = recording();
    const http = relayHttp(ORIGIN, send);
    for (const path of [
      "files",
      `files/${PATH_ID}`,
      "devices/slot-1",
      "label",
      "join",
      "join/claim",
      "space",
      "challenge",
    ]) {
      expect((await http(get(path)))?.status).toBe(200);
    }
    for (const path of [
      "",
      "files/",
      "files/x",
      `files/${PATH_ID}/x`,
      "../link",
      "files?x=1",
      "devices/",
      "devices/a.b",
      "link",
      "files#x",
    ]) {
      expect(await http(get(path))).toBeNull();
    }
    expect(calls.map((call) => call.url.slice(ORIGIN.length))).toEqual([
      "/v1/sync/files",
      `/v1/sync/files/${PATH_ID}`,
      "/v1/sync/devices/slot-1",
      "/v1/sync/label",
      "/v1/sync/join",
      "/v1/sync/join/claim",
      "/v1/sync/space",
      "/v1/sync/challenge",
    ]);
    for (const { init } of calls)
      expect(init).toMatchObject({
        credentials: "omit",
        redirect: "error",
        headers: { authorization: "Bearer s.d.t" },
      });
  });

  it("sends nothing at all for an origin that isn't plain https://<host>", async () => {
    const { calls, send } = recording();
    for (const origin of [
      "http://mcp.studium-autopilot.de",
      `${ORIGIN}/`,
      `${ORIGIN}:8443`,
      `${ORIGIN}/x`,
      "https://user@mcp.studium-autopilot.de",
      "https://localhost",
      "",
    ]) {
      expect(await relayHttp(origin, send)(get("files"))).toBeNull();
    }
    expect(calls).toEqual([]);
  });

  it("counts an answer from another address, or larger than any the relay gives, as none", async () => {
    const elsewhere = recording({ url: "https://evil.example/v1/sync/files" });
    expect(await relayHttp(ORIGIN, elsewhere.send)(get("files"))).toBeNull();
    const declared = recording({
      headers: { get: (name: string) => (name === "content-length" ? String(6 * 1024 * 1024) : null) },
    });
    expect(await relayHttp(ORIGIN, declared.send)(get("files"))).toBeNull();
    // Neither body is downloaded on: the transfer is aborted.
    expect([elsewhere.calls[0]?.init.signal.aborted, declared.calls[0]?.init.signal.aborted]).toEqual([true, true]);
    const read = recording({ arrayBuffer: async () => new ArrayBuffer(6 * 1024 * 1024) });
    expect(await relayHttp(ORIGIN, read.send)(get("files"))).toBeNull();
  });

  it("reads a streamed answer no further than the largest the relay gives, and stops its download there", async () => {
    let reads = 0;
    let cancelled = false;
    const megabyte = new Uint8Array(1024 * 1024);
    const endless: RelayBodyStream = {
      getReader: () => ({
        read: async () => {
          reads++;
          return { done: false, value: megabyte };
        },
        cancel: async () => void (cancelled = true),
      }),
    };
    const big = recording({ body: endless });
    expect(await relayHttp(ORIGIN, big.send)(get("files"))).toBeNull();
    // 5 MB is the most the relay sends: the sixth megabyte ends it.
    expect([reads, cancelled, big.calls[0]?.init.signal.aborted]).toEqual([6, true, true]);
  });

  it("passes a streamed answer on whole", async () => {
    const parts = ['{"error":', '"relay_paused"}'].map((text) => new TextEncoder().encode(text));
    const stream: RelayBodyStream = {
      getReader: () => {
        let next = 0;
        return {
          read: async () => (next < parts.length ? { done: false, value: parts[next++] } : { done: true }),
          cancel: async () => undefined,
        };
      },
    };
    const answer = await relayHttp(ORIGIN, recording({ status: 503, body: stream }).send)(get("files"));
    expect([answer?.status, new TextDecoder().decode(answer?.body)]).toEqual([503, '{"error":"relay_paused"}']);
  });

  it("counts a body that ends cleanly before its Content-Length as none, and judges only a length that counts the bytes read", async () => {
    const half = new Uint8Array(4125);
    const ending = (): RelayBodyStream => {
      let reads = 0;
      return {
        getReader: () => ({
          read: async () => (reads++ === 0 ? { done: false, value: half } : { done: true }),
          cancel: async () => undefined,
        }),
      };
    };
    const headers = (pairs: Record<string, string>) => ({ get: (name: string) => pairs[name] ?? null });
    const answer = (status: number, pairs: Record<string, string>) =>
      relayHttp(ORIGIN, recording({ status, headers: headers(pairs), body: ending() }).send)(get(`files/${PATH_ID}`));
    // The connection lost without an error after half the sealed file: part of an answer, never all of it.
    expect(await answer(200, { "content-length": "8221" })).toBeNull();
    // Whole, or without a length to judge by: the answer as it came.
    expect((await answer(200, { "content-length": "4125" }))?.body).toHaveLength(4125);
    expect((await answer(200, {}))?.body).toHaveLength(4125);
    // A length that counts other bytes: the platform decoded a Content-Encoding, or an answer that has no body (a 304 may declare
    // the full answer's length).
    expect((await answer(200, { "content-length": "8221", "content-encoding": "gzip" }))?.body).toHaveLength(4125);
    expect(
      (
        await relayHttp(
          ORIGIN,
          recording({
            status: 304,
            headers: headers({ "content-length": "812" }),
            arrayBuffer: async () => new ArrayBuffer(0),
          }).send,
        )(get("files"))
      )?.status,
    ).toBe(304);
  });

  it("passes the answer on, its status, headers and body", async () => {
    const { send } = recording({
      status: 503,
      headers: { get: (name: string) => (name === "retry-after" ? "30" : null) },
      arrayBuffer: async () => new TextEncoder().encode('{"error":"relay_paused"}').buffer,
    });
    const answer = await relayHttp(ORIGIN, send)(get("files"));
    expect([answer?.status, answer?.header("retry-after"), new TextDecoder().decode(answer?.body)]).toEqual([
      503,
      "30",
      '{"error":"relay_paused"}',
    ]);
  });

  it("answers none on a network failure, and none past its time limit, whatever the platform does with the abort", async () => {
    expect(await relayHttp(ORIGIN, recording(new TypeError("Network request failed")).send)(get("files"))).toBeNull();
    vi.useFakeTimers();
    const hung = recording("never");
    const answer = relayHttp(ORIGIN, hung.send)(get("files", 15_000));
    await vi.advanceTimersByTimeAsync(14_999);
    let settled = false;
    void answer.then(() => (settled = true));
    await vi.advanceTimersByTimeAsync(0);
    expect(settled).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    expect(await answer).toBeNull();
    expect(hung.calls[0]?.init.signal.aborted).toBe(true);
    // A body that never ends counts the same.
    const endless = recording({ arrayBuffer: () => new Promise(() => undefined) });
    const body = relayHttp(ORIGIN, endless.send)(get("files", 20_000));
    await vi.advanceTimersByTimeAsync(20_000);
    expect(await body).toBeNull();
  });

  it("never waits past its longest limit, and sends nothing without time", async () => {
    vi.useFakeTimers();
    const hung = recording("never");
    const answer = relayHttp(ORIGIN, hung.send)({ ...get("files"), timeoutMs: 60 * 60_000 });
    await vi.advanceTimersByTimeAsync(MAX_RELAY_REQUEST_MS);
    expect(await answer).toBeNull();
    for (const timeoutMs of [0, -1, Number.NaN])
      expect(await relayHttp(ORIGIN, hung.send)({ ...get("files"), timeoutMs })).toBeNull();
    expect(hung.calls).toHaveLength(1);
  });
});
