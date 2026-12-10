/**
 * A page asked beside a large download must not read as a closed network while the download's bytes come, and must again once
 * they stop: ILIAS may hold the page back until the video is through, and a connection that stalls when eduVPN drops sends nothing.
 */
import { describe, expect, it, vi } from "vitest";
import { LIMITS } from "../config";
import { UniError } from "../errors";
import { createCookieJar } from "./cookieJar";
import { createFetchTransport, type FetchResponseLike } from "./fetchTransport";
import { createHostContact } from "./hostContact";
import { createSession } from "./session";
import type { DownloadRequest, Transport, TransportRequest } from "./transport";
import { hostOf } from "./url";

const ILIAS = "https://ovidius.uni-tuebingen.de";
const VIDEO = `${ILIAS}/goto.php/file/9/download`;
const PAGE = `${ILIAS}/ilias.php?cmd=view`;

function setUp() {
  const clock = { t: 0, now: () => clock.t };
  const contact = createHostContact({ clock });
  let finishVideo: () => void = () => undefined;
  let videoBytes: () => void = () => undefined;
  const pageLimits: (number | undefined)[] = [];
  const transport: Transport = {
    // The video: its head comes at once, its bytes when the test says (the transport reports them as answers), its end too.
    download: async (request: DownloadRequest) => {
      request.onAnswer?.(request.url);
      videoBytes = () => request.onAnswer?.(request.url);
      await new Promise<void>((resolve) => (finishVideo = resolve));
      return { status: 200, url: request.url, headers: {}, bytes: 28_000_000, sha256: null };
    },
    // The page: ILIAS holds it back (it serves one session's requests one after the other) until the time runs out.
    text: async (request: TransportRequest) => {
      pageLimits.push(request.answerTimeoutMs);
      throw new UniError("timeout", { host: hostOf(request.url) });
    },
    clearCookies: async () => undefined,
  };
  const probe = { websiteAnswers: async () => true };
  const session = createSession({ service: "ilias", transport, throttle: { acquire: async () => () => undefined }, userAgent: "UA/1", probe, contact });
  /** Time passes while the video's bytes keep coming, a report a second as the transport gives them. */
  const streamFor = (ms: number) => {
    for (let passed = 0; passed < ms; passed += 1_000) {
      clock.t += 1_000;
      videoBytes();
    }
  };
  return { clock, session, pageLimits, streamFor, finishVideo: () => finishVideo() };
}

const kindOf = (error: unknown) => (error instanceof UniError ? error.kind : String(error));

describe("a host sending a large file is answering while its bytes come", () => {
  it("gives the page beside it its whole limit, and calls its timeout a timeout, not a closed network", async () => {
    const { session, pageLimits, streamFor, finishVideo } = setUp();
    const video = session.download({ url: VIDEO, destination: "tmp/video", maxBytes: 100_000_000 });
    await Promise.resolve();
    streamFor(LIMITS.contactFreshMs + 60_000);
    const page = session.fetchPage({ url: PAGE });
    streamFor(5_000);
    const error = await page.catch((caught: unknown) => caught);
    expect(pageLimits).toEqual([undefined]);
    expect(kindOf(error)).toBe("timeout");
    finishVideo();
    expect((await video).bytes).toBe(28_000_000);
  });

  it("reads a host whose download stalled as a closed network once nothing of it arrives, though the download is still open", async () => {
    const { clock, session, pageLimits, streamFor, finishVideo } = setUp();
    const video = session.download({ url: VIDEO, destination: "tmp/video", maxBytes: 100_000_000 });
    await Promise.resolve();
    streamFor(60_000);
    clock.t += LIMITS.contactFreshMs;
    const error = await session.fetchPage({ url: PAGE }).catch((caught: unknown) => caught);
    expect(pageLimits).toEqual([LIMITS.firstAnswerTimeoutMs]);
    expect(kindOf(error)).toBe("vpn-required");
    finishVideo();
    await video;
  });

  it("still reads a host that answers nothing as a closed network once nothing of it arrives", async () => {
    const { clock, session, pageLimits, finishVideo } = setUp();
    const video = session.download({ url: VIDEO, destination: "tmp/video", maxBytes: 100_000_000 });
    await Promise.resolve();
    finishVideo();
    await video;
    clock.t += LIMITS.contactFreshMs;
    const error = await session.fetchPage({ url: PAGE }).catch((caught: unknown) => caught);
    expect(pageLimits).toEqual([LIMITS.firstAnswerTimeoutMs]);
    expect(kindOf(error)).toBe("vpn-required");
  });
});

describe("the fetch transport", () => {
  it("reports a body's bytes as answers while they arrive, at most once a second", async () => {
    const clock = { t: 0, now: () => clock.t };
    const answers: number[] = [];
    const chunks = [1, 2, 3, 4, 5].map((n) => new Uint8Array(n));
    const body = {
      getReader: () => ({
        read: async () => {
          clock.t += 600;
          const value = chunks.shift();
          return value ? { done: false, value } : { done: true };
        },
        cancel: async () => undefined,
      }),
      cancel: async () => undefined,
    };
    const transport = createFetchTransport({
      fetch: async () => ({ status: 200, headers: { forEach: () => undefined, get: () => null }, body, arrayBuffer: async () => new ArrayBuffer(0) }),
      jar: createCookieJar(),
      clock,
      openWriter: async () => ({ write: async () => undefined, close: async () => undefined }),
    });
    await transport.download({
      url: VIDEO, method: "GET", headers: {}, body: null, redirect: "follow", timeoutMs: 60_000, maxBytes: 100, signal: null, destination: "tmp/x",
      onAnswer: () => void answers.push(clock.t),
    });
    // The head at 0; then bytes at 600, 1200, 1800, 2400, 3000: reported at 1200 and 2400.
    expect(answers).toEqual([0, 1200, 2400]);
  });

  it("reports each hop's answer as its head arrives, before the body is through", async () => {
    const events: string[] = [];
    let more: () => void = () => undefined;
    const body = {
      chunks: [new Uint8Array([1, 2]), new Uint8Array([3])],
      getReader() {
        return {
          read: async () => {
            const value = body.chunks.shift();
            if (!value) return { done: true };
            if (body.chunks.length === 0) await new Promise<void>((resolve) => (more = resolve));
            events.push(`chunk ${value.length}`);
            return { done: false, value };
          },
          cancel: async () => undefined,
        };
      },
      cancel: async () => undefined,
    };
    const response = (status: number, headers: Record<string, string>, withBody: boolean): FetchResponseLike => ({
      status,
      headers: { forEach: (run) => Object.entries(headers).forEach(([name, value]) => run(value, name)), get: (name) => headers[name] ?? null },
      body: withBody ? body : null,
      arrayBuffer: async () => new ArrayBuffer(0),
    });
    const transport = createFetchTransport({
      fetch: async (url) => (url.endsWith("/start") ? response(302, { location: `${ILIAS}/file` }, false) : response(200, {}, true)),
      jar: createCookieJar(),
      clock: { now: () => 0 },
      openWriter: async () => ({ write: async () => undefined, close: async () => undefined }),
    });
    const done = transport.download({
      url: `${ILIAS}/start`, method: "GET", headers: {}, body: null, redirect: "follow", timeoutMs: 60_000, maxBytes: 100, signal: null, destination: "tmp/x",
      onAnswer: (url) => void events.push(`answer ${url}`),
    });
    await vi.waitFor(() => expect(events).toEqual([`answer ${ILIAS}/start`, `answer ${ILIAS}/file`, "chunk 2"]));
    more();
    await done;
    expect(events).toEqual([`answer ${ILIAS}/start`, `answer ${ILIAS}/file`, "chunk 2", "chunk 1"]);
  });
});
