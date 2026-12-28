import { afterEach, expect, it, vi } from "vitest";
import { LIVE_GONE_MS } from "@studium-autopilot/relay/server";
import { SyncSpace } from "./syncSpace";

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

it("takes a device without a sign of life for gone at the next change, and tells the others", async () => {
  vi.stubGlobal("WebSocketRequestResponsePair", class {});
  vi.spyOn(Date, "now").mockReturnValue(NOW);
  const long = NOW - 10 * LIVE_GONE_MS;
  const phone = socket("phone", long, NOW - 40_000);
  const lost = socket("lost", long, NOW - LIVE_GONE_MS - 1);
  const fresh = socket("fresh", NOW - 1_000, null);
  const sockets = [phone, lost, fresh];
  const space = new SyncSpace({
    acceptWebSocket: () => undefined,
    getWebSockets: () => sockets,
    setWebSocketAutoResponse: () => undefined,
    getWebSocketAutoResponseTimestamp: (one) => (one as unknown as typeof phone).answered,
  });
  await space.fetch(new Request("https://space/changed?slot=phone&seq=7"));
  expect(sockets.map((one) => one.readyState)).toEqual([1, 2, 1]);
  expect([phone.heard, fresh.heard]).toEqual([['{"others":1}'], ['{"others":1}', '{"seq":7}']]);
});
