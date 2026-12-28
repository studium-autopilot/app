import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LIVE_PING, LIVE_PONG, LIVE_REMOVED } from "@studium-autopilot/relay";
import {
  liveChannel,
  PING_EVERY_MS,
  PONG_WITHIN_MS,
  relayLiveDial,
  type LiveHandlers,
  type PlatformSocket,
} from "./live";

beforeEach(() => void vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] }));
afterEach(() => void vi.useRealTimers());

const CREDENTIAL = { space: "s1", slot: "d1", token: "t1" };

function channelOver(credential: () => typeof CREDENTIAL | null = () => CREDENTIAL) {
  const lines: { handlers: LiveHandlers; sent: string[]; closed: boolean }[] = [];
  const heard = { changed: 0, states: [] as unknown[] };
  let seq: number | null = 5;
  const channel = liveChannel({
    dial: (_authorization, handlers) => {
      const line = { handlers, sent: [] as string[], closed: false };
      lines.push(line);
      return { send: (text) => void line.sent.push(text), close: () => void (line.closed = true) };
    },
    credential: async () => credential(),
    seq: () => seq,
    changed: () => void heard.changed++,
    state: (state) => void heard.states.push(state),
  });
  return {
    channel,
    lines,
    heard,
    holds: (next: number) => void (seq = next),
    wait: (ms: number) => vi.advanceTimersByTimeAsync(ms),
  };
}

describe("the device's live channel", () => {
  it("syncs only for a number the device doesn't hold, also one it missed while the line was down", async () => {
    const { channel, lines, heard, wait } = channelOver();
    channel.set(true);
    await wait(0);
    lines[0]!.handlers.message('{"seq":5,"others":1}');
    expect([heard.changed, heard.states.at(-1)]).toEqual([0, { connected: true, others: 1 }]);
    lines[0]!.handlers.message('{"seq":6}');
    expect(heard.changed).toBe(1);
    lines[0]!.handlers.closed(1006);
    expect(heard.states.at(-1)).toEqual({ connected: false, others: 0 });
    await wait(1_000);
    lines[1]!.handlers.message('{"seq":9,"others":0}');
    expect([lines.length, heard.changed]).toEqual([2, 2]);
  });

  it("takes a line without an answer to its sign of life for dead, and asks a refusing server ever less often", async () => {
    const { channel, lines, wait } = channelOver();
    channel.set(true);
    await wait(0);
    lines[0]!.handlers.message('{"seq":5,"others":0}');
    await wait(PING_EVERY_MS);
    lines[0]!.handlers.message(LIVE_PONG);
    await wait(PING_EVERY_MS);
    expect([lines[0]!.sent, lines[0]!.closed]).toEqual([[LIVE_PING, LIVE_PING], false]);
    await wait(PONG_WITHIN_MS);
    expect(lines[0]!.closed).toBe(true);
    for (let i = 0; i < 60; i++) {
      await wait(60_000);
      lines.at(-1)!.handlers.closed(1006);
    }
    expect(lines.length).toBeLessThan(22);
  });

  it("closes at once when the app leaves the front, hears nothing more, and syncs when this device was removed", async () => {
    const { channel, lines, heard, wait } = channelOver();
    channel.set(true);
    await wait(0);
    lines[0]!.handlers.closed(LIVE_REMOVED);
    expect(heard.changed).toBe(1);
    await wait(1_000);
    channel.set(false);
    lines[1]!.handlers.message('{"seq":99}');
    await wait(10 * 60_000);
    expect([lines[1]!.closed, lines.length, heard.changed]).toEqual([true, 2, 1]);
  });

  it("goes only to the relay's own address over TLS, the credential in the header alone", () => {
    const opened: { url: string; headers: unknown }[] = [];
    const socket = { send: () => undefined, close: () => undefined } as unknown as PlatformSocket;
    const open = (url: string, headers: unknown) => (opened.push({ url, headers }), socket);
    const none = { opened: () => undefined, message: () => undefined, closed: () => undefined };
    relayLiveDial("https://relay.example", open)("Bearer s.d.t", none);
    for (const bad of ["http://relay.example", "https://relay.example/x", "https://a@relay.example"])
      relayLiveDial(bad, open)("Bearer s.d.t", none);
    expect(opened).toEqual([{ url: "wss://relay.example/v1/sync/live", headers: { Authorization: "Bearer s.d.t" } }]);
  });
});
