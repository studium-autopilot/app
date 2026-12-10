/**
 * The Worker's transport for the Studierendenwerk's feed (`mensaTransport`): exactly a canteen's feed URL, a GET, no redirect
 * followed, the size cap while the body streams, the time limit, and errors that carry the host only. Its throttle
 * (`mensaStarts`) spaces starts without a slot or a queue, and a fetch ends before the source stops counting it as running.
 */
import { CANTEENS, isUniError, mealPlanUrl, MEAL_PLAN_MAX_BYTES, THROTTLE, type TransportRequest } from "@studium-autopilot/uni";
import { describe, expect, it } from "vitest";
import { isMensaFeedUrl, MENSA_MAX_BYTES, MENSA_RUNNING_MS, MENSA_TIMEOUT_MS, mensaStarts, mensaTransport } from "./outbound";

const NOW = Date.UTC(2026, 10, 23, 11, 0);
const MORGENSTELLE = CANTEENS.find((canteen) => canteen.id === "morgenstelle")!;
const FEED_URL = mealPlanUrl(MORGENSTELLE, NOW);

const get = (url: string, extra: Partial<TransportRequest> = {}): TransportRequest => ({
  url,
  method: "GET",
  headers: { accept: "text/html", "accept-language": "de", "user-agent": "StudiumAutopilot-Connector/test" },
  body: null,
  redirect: "follow",
  timeoutMs: 60_000,
  maxBytes: MEAL_PLAN_MAX_BYTES,
  signal: null,
  ...extra,
});

function recording(answer: (url: string, init: RequestInit) => Response | Promise<Response>) {
  const calls: { url: string; init: RequestInit }[] = [];
  const fetch = async (url: string, init: RequestInit) => (calls.push({ url, init }), answer(url, init));
  return { transport: mensaTransport(fetch), calls };
}

const kindOf = async (promise: Promise<unknown>) => {
  try {
    await promise;
    return "resolved";
  } catch (error) {
    return isUniError(error) ? `${error.kind} ${error.message}` : `foreign ${String(error)}`;
  }
};

describe("isMensaFeedUrl", () => {
  it("accepts the feed URL of every canteen as the app's reader writes it", () => {
    for (const canteen of CANTEENS) expect(isMensaFeedUrl(mealPlanUrl(canteen, NOW))).toBe(true);
  });

  it("refuses anything else on the host and every other host", () => {
    for (const url of [
      "https://www.my-stuwe.de/wp-json/mealplans/v1/canteens/999?lang=de&t=1",
      "https://www.my-stuwe.de/wp-json/mealplans/v1/canteens/621?lang=en&t=1",
      "https://www.my-stuwe.de/wp-json/mealplans/v1/canteens/621?lang=de&t=1&x=2",
      "https://www.my-stuwe.de/wp-json/mealplans/v1/canteens/621?lang=de&t=1#a",
      "https://www.my-stuwe.de/wp-json/mealplans/v1/canteens/621/../../wp/v2/users?lang=de&t=1",
      "https://www.my-stuwe.de/wp-json/wp/v2/users",
      "https://www.my-stuwe.de/mensa/",
      "http://www.my-stuwe.de/wp-json/mealplans/v1/canteens/621?lang=de&t=1",
      "https://www.my-stuwe.de:8443/wp-json/mealplans/v1/canteens/621?lang=de&t=1",
      "https://www.my-stuwe.de.evil.example/wp-json/mealplans/v1/canteens/621?lang=de&t=1",
      "https://user@www.my-stuwe.de/wp-json/mealplans/v1/canteens/621?lang=de&t=1",
      "https://wwwxmy-stuwe.de/wp-json/mealplans/v1/canteens/621?lang=de&t=1",
      "https://my-stuwe.de/wp-json/mealplans/v1/canteens/621?lang=de&t=1",
    ]) {
      expect(isMensaFeedUrl(url), url).toBe(false);
    }
  });
});

/** How long Cloudflare keeps a request's `waitUntil` work running after its client disconnects (Workers › Context). */
const WAIT_UNTIL_AFTER_DISCONNECT_MS = 30_000;

describe("the mensa session's time bound", () => {
  it("ends a fetch before the source stops counting it as running, and that before Cloudflare cancels a disconnected call", () => {
    // No call waits behind another canteen's fetch (the source answers busy), so a fetch waits at most one spacing for its start
    // (`mensaStarts`), then at most MENSA_TIMEOUT_MS, the body included.
    const longest = THROTTLE.mensa.spacingMs + MENSA_TIMEOUT_MS;
    expect(longest).toBeLessThan(MENSA_RUNNING_MS);
    expect(MENSA_RUNNING_MS).toBeLessThan(WAIT_UNTIL_AFTER_DISCONNECT_MS);
  });
});

describe("mensaStarts", () => {
  it("spaces starts, each caller on a timer of its own, and has no slot a caller could keep or be handed", async () => {
    let now = 1_000_000;
    const slept: number[] = [];
    const starts = mensaStarts(1_000, { clock: { now: () => now }, sleep: async (ms) => void slept.push(ms) });
    await starts.acquire();
    // The first caller never gives anything back, and the next still starts, one spacing later.
    await starts.acquire();
    now += 300;
    await starts.acquire();
    expect(slept).toEqual([1_000, 1_700]);
    now += 5_000;
    (await starts.acquire())();
    expect(slept).toHaveLength(2);
  });
});

describe("mensaTransport", () => {
  it("GETs the feed with the session's User-Agent, no redirect followed, a time limit and no cookie", async () => {
    const { transport, calls } = recording(() => new Response('{"621":{"menus":[]}}', { headers: { "content-type": "application/json", "set-cookie": "a=b" } }));
    const answer = await transport.text(get(FEED_URL));
    expect(answer).toMatchObject({ status: 200, url: FEED_URL, body: '{"621":{"menus":[]}}' });
    expect(answer.headers["set-cookie"]).toBeUndefined();
    expect(calls).toHaveLength(1);
    expect(calls[0]?.init).toMatchObject({ method: "GET", redirect: "manual", headers: { accept: "application/json", "user-agent": "StudiumAutopilot-Connector/test" } });
    expect(calls[0]?.init.signal).toBeInstanceOf(AbortSignal);
    expect(JSON.stringify(calls[0]?.init.headers)).not.toMatch(/cookie|authorization/i);
  });

  it("never sends a request to another URL, a POST or a download", async () => {
    const { transport, calls } = recording(() => new Response("{}"));
    expect(await kindOf(transport.text(get("https://evil.example/wp-json/mealplans/v1/canteens/621?lang=de&t=1")))).toBe("blocked-host blocked-host (www.my-stuwe.de)");
    expect(await kindOf(transport.text(get(FEED_URL, { method: "POST", body: "a=b" })))).toMatch(/^blocked-host/);
    expect(await kindOf(transport.download({ ...get(FEED_URL), destination: "x" }))).toMatch(/^blocked-host/);
    expect(calls).toHaveLength(0);
  });

  it("gives a redirect back as it is instead of following it", async () => {
    const { transport, calls } = recording(() => new Response(null, { status: 302, headers: { location: "https://evil.example/" } }));
    expect(await transport.text(get(FEED_URL))).toMatchObject({ status: 302, url: FEED_URL });
    expect(calls).toHaveLength(1);
  });

  it("stops reading past the cap, by the declared length and while the body streams", async () => {
    const declared = recording(() => new Response("{}", { headers: { "content-length": String(MENSA_MAX_BYTES + 1) } }));
    expect(await kindOf(declared.transport.text(get(FEED_URL)))).toMatch(/^too-large/);
    let pulled = 0;
    const endless = recording(
      () =>
        new Response(
          new ReadableStream<Uint8Array>({
            pull(controller) {
              pulled += 64 * 1024;
              controller.enqueue(new Uint8Array(64 * 1024));
            },
          }),
        ),
    );
    expect(await kindOf(endless.transport.text(get(FEED_URL, { maxBytes: 10 * 1024 * 1024 })))).toMatch(/^too-large/);
    expect(pulled).toBeLessThan(MENSA_MAX_BYTES + 4 * 64 * 1024);
  });

  it("caps the feed at 256 KB, far below the app's 2 MB: a feed that large would cost a request more than Free's CPU", async () => {
    expect(MENSA_MAX_BYTES).toBe(256 * 1024);
    const body = (bytes: number) => recording(() => new Response(new Uint8Array(bytes).fill(0x20)));
    expect(await kindOf(body(MENSA_MAX_BYTES + 1).transport.text(get(FEED_URL)))).toMatch(/^too-large/);
    expect(await kindOf(body(300 * 1024).transport.text(get(FEED_URL)))).toMatch(/^too-large/);
    expect((await body(MENSA_MAX_BYTES).transport.text(get(FEED_URL))).body).toHaveLength(MENSA_MAX_BYTES);
  });

  it("ends a request that takes too long as a timeout, and a failed one as network, naming only the host", async () => {
    const slow = recording(
      (_url, init) =>
        new Promise<Response>((_resolve, reject) => init.signal?.addEventListener("abort", () => reject((init.signal as AbortSignal).reason))),
    );
    expect(await kindOf(slow.transport.text(get(FEED_URL, { timeoutMs: 50 })))).toBe("timeout timeout (www.my-stuwe.de)");
    const broken = recording(() => {
      throw new TypeError(`fetch failed for ${FEED_URL}`);
    });
    expect(await kindOf(broken.transport.text(get(FEED_URL)))).toBe("network network (www.my-stuwe.de)");
  });
});
