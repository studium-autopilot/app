import { describe, expect, it, vi } from "vitest";
import { connectorHttp, type ConnectorFetch } from "./connectorHttp";

const ORIGIN = "https://mcp.studium-autopilot.de";

function recording(answer: Partial<Awaited<ReturnType<ConnectorFetch>>> | Error = {}) {
  const calls: { url: string; init: Parameters<ConnectorFetch>[1] }[] = [];
  const send: ConnectorFetch = async (url, init) => {
    calls.push({ url, init });
    if (answer instanceof Error) throw answer;
    return { status: 200, url, headers: { get: () => null }, text: async () => "{}", ...answer };
  };
  return { calls, send };
}

describe("connectorHttp", () => {
  it("sends only to the connector's /v1/ address, without cookies and without following a redirect", async () => {
    const { calls, send } = recording();
    const http = connectorHttp(ORIGIN, send);
    expect(await http({ method: "GET", url: `${ORIGIN}/v1/link`, headers: { authorization: "Bearer x" } })).toEqual({
      status: 200,
      body: "{}",
      retryAfter: null,
    });
    for (const url of [
      "https://mcp.studium-autopilot.de.evil.example/v1/link",
      `${ORIGIN}/mcp`,
      "http://mcp.studium-autopilot.de/v1/link",
      `${ORIGIN}@evil.example/v1/`,
    ]) {
      expect(await http({ method: "GET", url, headers: {} })).toBeNull();
    }
    expect(calls).toHaveLength(1);
    expect(calls[0]?.init).toMatchObject({
      credentials: "omit",
      redirect: "error",
      headers: { authorization: "Bearer x" },
    });
  });

  it("sends nothing that a URL parser reads as outside /v1/ (dot segments, encoded too, and backslashes)", async () => {
    const { calls, send } = recording();
    const http = connectorHttp(ORIGIN, send);
    for (const url of [
      `${ORIGIN}/v1/../mcp`,
      `${ORIGIN}/v1/%2e%2e/mcp`,
      `${ORIGIN}/v1/%2E./mcp`,
      `${ORIGIN}/v1\\..\\mcp`,
      "https://user@mcp.studium-autopilot.de/v1/link",
      "not a url",
    ]) {
      expect(await http({ method: "GET", url, headers: {} }), url).toBeNull();
    }
    expect(calls).toHaveLength(0);
    const moved = recording({ url: `${ORIGIN}/v1/../mcp` });
    expect(
      await connectorHttp(ORIGIN, moved.send)({ method: "GET", url: `${ORIGIN}/v1/link`, headers: {} }),
    ).toBeNull();
  });

  it("gives up on a body that stalls past the time limit", async () => {
    vi.useFakeTimers();
    try {
      const stalled = recording({ text: () => new Promise<string>(() => undefined) });
      const answer = connectorHttp(ORIGIN, stalled.send)({ method: "GET", url: `${ORIGIN}/v1/link`, headers: {} });
      await vi.advanceTimersByTimeAsync(20_000);
      expect(await answer).toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });

  it("counts an answer from another address as none", async () => {
    const { send } = recording({ url: "https://evil.example/v1/link" });
    expect(await connectorHttp(ORIGIN, send)({ method: "GET", url: `${ORIGIN}/v1/link`, headers: {} })).toBeNull();
  });

  it("passes a 429's retry-after on, and a network failure as no answer", async () => {
    const limited = recording({
      status: 429,
      headers: { get: (name: string) => (name === "retry-after" ? "30" : null) },
    });
    expect(
      await connectorHttp(
        ORIGIN,
        limited.send,
      )({ method: "POST", url: `${ORIGIN}/v1/link/code`, headers: {}, body: "{}" }),
    ).toMatchObject({ status: 429, retryAfter: 30 });
    const failed = recording(new TypeError("Network request failed"));
    expect(
      await connectorHttp(ORIGIN, failed.send)({ method: "GET", url: `${ORIGIN}/v1/link`, headers: {} }),
    ).toBeNull();
  });
});
