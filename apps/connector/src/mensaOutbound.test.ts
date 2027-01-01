/** Outbound Mensa transport safety: strict allowlist of the feeds and the two overviews of opening hours, GET-only, no redirects/cookies, 256 KB stream cap, and timeouts. */
import { CANTEENS, isUniError, mealPlanUrl, MEAL_PLAN_MAX_BYTES, type TransportRequest } from "@studium-autopilot/uni";
import { describe, expect, it } from "vitest";
import { isMensaFeedUrl, isMensaHoursUrl, MENSA_MAX_BYTES, mensaTransport } from "./outbound";

const NOW = Date.UTC(2026, 10, 23, 11, 0);
const FEED_URL = mealPlanUrl(
  CANTEENS.find((c) => c.id === "morgenstelle")!,
  NOW,
);

const get = (url: string, extra: Partial<TransportRequest> = {}): TransportRequest => ({
  url,
  method: "GET",
  headers: { accept: "text/html", "user-agent": "StudiumAutopilot-Connector/test" },
  body: null,
  redirect: "follow",
  timeoutMs: 60_000,
  maxBytes: MEAL_PLAN_MAX_BYTES,
  signal: null,
  ...extra,
});

function recording(answer: (url: string, init: RequestInit) => Response | Promise<Response>) {
  const calls: { url: string; init: RequestInit }[] = [];
  return { transport: mensaTransport(async (url, init) => (calls.push({ url, init }), answer(url, init))), calls };
}

const kindOf = async (p: Promise<unknown>) => {
  try {
    await p;
    return "resolved";
  } catch (e) {
    return isUniError(e) ? `${e.kind} ${e.message}` : `foreign ${String(e)}`;
  }
};

describe("outbound Mensa transport safety", () => {
  it("allows only known canteen feed URLs and refuses other hosts, schemes, ports or paths", () => {
    for (const c of CANTEENS) expect(isMensaFeedUrl(mealPlanUrl(c, NOW))).toBe(true);
    for (const bad of [
      "https://www.my-stuwe.de/wp-json/mealplans/v1/canteens/999?lang=de&t=1",
      "http://www.my-stuwe.de/wp-json/mealplans/v1/canteens/621?lang=de&t=1",
      "https://www.my-stuwe.de:8443/wp-json/mealplans/v1/canteens/621?lang=de&t=1",
      "https://www.my-stuwe.de.evil.example/wp-json/mealplans/v1/canteens/621?lang=de&t=1",
      "https://www.my-stuwe.de/wp-json/mealplans/v1/canteens/621/../../wp/v2/users?lang=de&t=1",
    ]) {
      expect(isMensaFeedUrl(bad), bad).toBe(false);
    }
  });

  it("reaches the canteens' two overviews of opening hours, and no other page of the site", async () => {
    const pages = new Set(CANTEENS.map((c) => c.hoursSource.url));
    expect(pages.size).toBe(2);
    for (const url of pages) {
      expect(isMensaHoursUrl(url)).toBe(true);
      const page = recording(() => new Response("<html></html>"));
      expect((await page.transport.text(get(url))).status).toBe(200);
      expect(page.calls[0]?.init).toMatchObject({ redirect: "manual", headers: { accept: "text/html" } });
      for (const bad of [
        url.replace("https:", "http:"),
        url.replace("www.my-stuwe.de", "www.my-stuwe.de.evil.example"),
        url.replace("tubingen", "stuttgart"),
        `${url}&page=2`,
        `${url}#x`,
        "https://www.my-stuwe.de/oeffnungszeiten/",
        "https://www.my-stuwe.de/",
      ]) {
        const refused = recording(() => new Response("<html></html>"));
        expect(await kindOf(refused.transport.text(get(bad))), bad).toMatch(/^blocked-host/);
        expect(refused.calls).toHaveLength(0);
      }
    }
  });

  it("enforces GET-only, no redirects/cookies, 256 KB stream cap, and host-only timeout/network errors", async () => {
    const ok = recording(() => new Response('{"621":{"menus":[]}}', { headers: { "set-cookie": "a=b" } }));
    const res = await ok.transport.text(get(FEED_URL));
    expect([res.status, res.headers["set-cookie"]]).toEqual([200, undefined]);
    expect(ok.calls[0]?.init).toMatchObject({ method: "GET", redirect: "manual" });

    const blocked = recording(() => new Response("{}"));
    expect(await kindOf(blocked.transport.text(get("https://evil.example/x")))).toBe(
      "blocked-host blocked-host (www.my-stuwe.de)",
    );
    expect(await kindOf(blocked.transport.text(get(FEED_URL, { method: "POST", body: "x" })))).toMatch(/^blocked-host/);
    expect(blocked.calls).toHaveLength(0);

    const redir = recording(() => new Response(null, { status: 302, headers: { location: "https://evil.example/" } }));
    expect((await redir.transport.text(get(FEED_URL))).status).toBe(302);
    expect(redir.calls).toHaveLength(1);

    let pulled = 0;
    const endless = recording(
      () =>
        new Response(
          new ReadableStream<Uint8Array>({
            pull(c) {
              pulled += 64 * 1024;
              c.enqueue(new Uint8Array(64 * 1024));
            },
          }),
        ),
    );
    expect(await kindOf(endless.transport.text(get(FEED_URL, { maxBytes: 10 * 1024 * 1024 })))).toMatch(/^too-large/);
    expect(pulled).toBeLessThan(MENSA_MAX_BYTES + 4 * 64 * 1024);

    const slow = recording(
      (_u, init) =>
        new Promise<Response>((_r, rej) =>
          init.signal?.addEventListener("abort", () => rej((init.signal as AbortSignal).reason)),
        ),
    );
    expect(await kindOf(slow.transport.text(get(FEED_URL, { timeoutMs: 50 })))).toBe(
      "timeout timeout (www.my-stuwe.de)",
    );
  });
});
