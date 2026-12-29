import { afterEach, expect, it, vi } from "vitest";
import { LIVE_GONE_MS } from "@studium-autopilot/relay/server";
import { HUB_MS, relayLive, SyncSpace } from "./syncSpace";

afterEach(() => void vi.unstubAllGlobals());

const NOW = 1_794_800_000_000;

/** A socket as workerd keeps it, open since `at`, its last sign of life answered at `answered`. */
function socket(slot: string, at: number, answered: number | null) {
  const heard: string[] = [];
  const one = {
    readyState: 1,
    heard,
    answered: answered === null ? null : new Date(answered),
    send: (text: string) => void heard.push(text),
    close: () => void (one.readyState = 2),
    serializeAttachment: () => undefined,
    deserializeAttachment: () => ({ slot, at }),
  };
  return one;
}

function hubOf(sockets: ReturnType<typeof socket>[]) {
  vi.stubGlobal("WebSocketRequestResponsePair", class {});
  return new SyncSpace({
    acceptWebSocket: () => undefined,
    getWebSockets: () => sockets,
    setWebSocketAutoResponse: () => undefined,
    getWebSocketAutoResponseTimestamp: (one) => (one as unknown as (typeof sockets)[number]).answered,
  });
}

it("tells the others at once that a removed device is gone, before its socket's own close event", async () => {
  const [phone, pc] = [socket("phone", NOW, NOW), socket("pc", NOW, NOW)];
  await hubOf([phone, pc]).fetch(new Request("https://space/removed?slot=pc"));
  expect([phone.heard, pc.heard, pc.readyState]).toEqual([['{"others":0}'], ['{"end":4001}'], 2]);
});

it("doesn't wait for a hub that never answers", async () => {
  vi.useFakeTimers();
  const live = relayLive(
    { idFromName: (name) => name, get: () => ({ fetch: () => new Promise(() => undefined) }) },
    false,
  );
  const removed = expect(live.removed("space", "pc")).rejects.toThrow("didn't answer");
  await vi.advanceTimersByTimeAsync(HUB_MS);
  await removed;
  vi.useRealTimers();
});

it("counts Cloudflare's own error for a hub as a failure, and never runs one outside the EU", async () => {
  const over = {
    idFromName: (name: string) => name,
    get: () => ({ fetch: async () => new Response("over the day's limit", { status: 503 }) }),
  };
  const live = relayLive({ ...over, jurisdiction: () => over }, true);
  await expect(live.changed("space", "pc", 7)).rejects.toThrow("answered 503");
  await expect(live.connect("space", "pc", 7)).rejects.toThrow("answered 503");
  await expect(relayLive(over, true).changed("space", "pc", 7)).rejects.toThrow("in the EU");
});

it("takes a device without a sign of life for gone at the next change, and tells the others", async () => {
  vi.spyOn(Date, "now").mockReturnValue(NOW);
  const long = NOW - 10 * LIVE_GONE_MS;
  const phone = socket("phone", long, NOW - 40_000);
  const lost = socket("lost", long, NOW - LIVE_GONE_MS - 1);
  const fresh = socket("fresh", NOW - 1_000, null);
  const sockets = [phone, lost, fresh];
  const space = hubOf(sockets);
  await space.fetch(new Request("https://space/changed?slot=phone&seq=7"));
  expect(sockets.map((one) => one.readyState)).toEqual([1, 2, 1]);
  expect([phone.heard, fresh.heard]).toEqual([['{"others":1}'], ['{"others":1}', '{"seq":7}']]);
});
