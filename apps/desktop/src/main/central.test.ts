import { describe, expect, it } from "vitest";
import { CENTRAL_BASE_URL, fetchCentralData, systemClock } from "@studium-autopilot/core";
import { UniError, type FetchLike } from "@studium-autopilot/uni";
import { CENTRAL_MAX_BYTES, createCentralGet, isCentralUrl } from "./central";

type FetchInit = Parameters<FetchLike>[1];
type FetchResponseLike = Awaited<ReturnType<FetchLike>>;

const MANIFEST = `${CENTRAL_BASE_URL}manifest.json?t=29741234`;
const TERMINE = `${CENTRAL_BASE_URL}termine.json?v=0123abcd`;

type Answer = (url: string, init: FetchInit) => Response | Promise<Response>;

/** A fake internet: every hop it was asked for, with its init, and the answer the test gives. */
function rig(answer: Answer): { get: (url: string) => ReturnType<ReturnType<typeof createCentralGet>>; hops: { url: string; init: FetchInit }[] } {
  const hops: { url: string; init: FetchInit }[] = [];
  const fetch: FetchLike = async (url, init) => {
    hops.push({ url, init });
    return (await answer(url, init)) as unknown as FetchResponseLike;
  };
  return { get: createCentralGet({ fetch, answerTimeoutMs: 50, timeoutMs: 200 }), hops };
}

const json = (text: string) => new Response(text, { status: 200, headers: { "content-type": "application/json" } });
const redirect = (location: string) => new Response(null, { status: 302, headers: { location } });

async function failure(work: Promise<unknown>): Promise<string> {
  const error = await work.then(() => null, (caught: unknown) => caught);
  expect(error).toBeInstanceOf(UniError);
  return (error as UniError).kind;
}

describe("the central data's addresses", () => {
  it("are exactly those fetchCentralData builds: the manifest with its minute, a file it reads with its version", () => {
    expect([MANIFEST, TERMINE, `${CENTRAL_BASE_URL}quellen.json?v=ffffffff`].map(isCentralUrl)).toEqual([true, true, true]);
    for (const url of [
      `${CENTRAL_BASE_URL}manifest.json`,
      `${CENTRAL_BASE_URL}termine.json`,
      `${CENTRAL_BASE_URL}unterlagen.json?v=0123abcd`,
      `${CENTRAL_BASE_URL}termine.json?v=0123ABCD`,
      `${CENTRAL_BASE_URL}termine.json?v=0123abcd&x=1`,
      `${CENTRAL_BASE_URL}../v2/termine.json?v=0123abcd`,
      `${CENTRAL_BASE_URL}FORMAT.md`,
      "https://studium-autopilot.github.io/ecoba-daten/v1/termine.json?v=0123abcd#x",
      "http://studium-autopilot.github.io/ecoba-daten/v1/manifest.json?t=1",
      "https://studium-autopilot.github.io.boese.example.org/ecoba-daten/v1/manifest.json?t=1",
      "https://studium-autopilot.github.io:8443/ecoba-daten/v1/manifest.json?t=1",
      "https://x@studium-autopilot.github.io/ecoba-daten/v1/manifest.json?t=1",
      "https://ovidius.uni-tuebingen.de/ilias3/",
    ]) {
      expect(isCentralUrl(url), url).toBe(false);
    }
  });
});

describe("the main process's central GET", () => {
  it("fetches the manifest as the iPhone does: one plain GET, no header but accept, no cookies, redirects by hand", async () => {
    const { get, hops } = rig(() => json('{"schema":1}'));
    const answer = await get(MANIFEST);
    expect([answer.status, new TextDecoder().decode(answer.bytes)]).toEqual([200, '{"schema":1}']);
    expect(hops).toHaveLength(1);
    expect(hops[0]?.init).toMatchObject({ method: "GET", headers: { accept: "application/json" }, body: null, redirect: "manual", credentials: "omit" });
  });

  it("refuses any other address before anything is sent", async () => {
    const { get, hops } = rig(() => json("{}"));
    for (const url of ["https://boese.example.org/sammeln", `${CENTRAL_BASE_URL}FORMAT.md`, "https://ovidius.uni-tuebingen.de/ilias3/"]) {
      expect(await failure(get(url)), url).toBe("blocked-host");
    }
    expect(hops).toEqual([]);
  });

  it("follows a redirect only to another of the central data's addresses, so the final URL is one too", async () => {
    const ok = rig((url) => (url === MANIFEST ? redirect(`/ecoba-daten/v1/manifest.json?t=29741235`) : json("{}")));
    expect((await ok.get(MANIFEST)).status).toBe(200);
    expect(ok.hops.map((hop) => hop.url)).toEqual([MANIFEST, `${CENTRAL_BASE_URL}manifest.json?t=29741235`]);

    for (const target of ["https://boese.example.org/manifest.json", `${CENTRAL_BASE_URL}FORMAT.md`, "http://studium-autopilot.github.io/ecoba-daten/v1/manifest.json?t=1", "::"]) {
      const away = rig((url) => (url === MANIFEST ? redirect(target) : json("{}")));
      expect(await failure(away.get(MANIFEST)), target).toBe("blocked-host");
      expect(away.hops.map((hop) => hop.url), target).toEqual([MANIFEST]);
    }
  });

  it("stops a redirect loop", async () => {
    const { get, hops } = rig(() => redirect(MANIFEST));
    expect(await failure(get(MANIFEST))).toBe("blocked-host");
    expect(hops.length).toBeLessThanOrEqual(5);
  });

  it("reads at most 4 MB, declared or streamed", async () => {
    const declared = rig(() => new Response("{}", { headers: { "content-length": String(CENTRAL_MAX_BYTES + 1) } }));
    expect(await failure(declared.get(TERMINE))).toBe("too-large");
    const chunk = new Uint8Array(1024 * 1024);
    const streamed = rig(() => new Response(new ReadableStream({ pull: (c) => c.enqueue(chunk) })));
    expect(await failure(streamed.get(TERMINE))).toBe("too-large");
    const fits = rig(() => new Response(new Uint8Array(CENTRAL_MAX_BYTES)));
    expect((await fits.get(TERMINE)).bytes.length).toBe(CENTRAL_MAX_BYTES);
  });

  it("hands back an HTTP error as the iPhone does, and fails without an answer", async () => {
    expect((await rig(() => new Response("nope", { status: 503 })).get(MANIFEST)).status).toBe(503);
    expect(await failure(rig(() => Promise.reject(new TypeError("fetch failed"))).get(MANIFEST))).toBe("network");
    const silent = rig((_url, init) => new Promise<Response>((_resolve, reject) => (init.signal as AbortSignal).addEventListener("abort", () => reject(new Error("aborted")))));
    expect(await failure(silent.get(MANIFEST))).toBe("timeout");
  });

  it("gives fetchCentralData what it needs: a failure is offline, a 5xx an HTTP error, as on the phone", async () => {
    const deps = { sha256: () => "", utf8: (b: Uint8Array) => new TextDecoder().decode(b), clock: systemClock };
    const offline = await fetchCentralData({ ...deps, get: rig(() => Promise.reject(new TypeError("fetch failed"))).get }, {});
    expect(offline).toEqual({ kind: "failed", error: { kind: "offline" } });
    const down = await fetchCentralData({ ...deps, get: rig(() => new Response("", { status: 503 })).get }, {});
    expect(down).toEqual({ kind: "failed", error: { kind: "http", status: 503 } });
  });
});
