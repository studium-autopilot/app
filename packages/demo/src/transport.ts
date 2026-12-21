/**
 * The demo `Transport`: every request to ovidius, the IdP, Alma, the Studierendenwerk or the university's website goes to an
 * in-memory server that serves invented pages, files, feeds and meal plans relative to the clock. It keeps the transport
 * contract like NSURLSession: host-only cookies (also from redirect responses, none for an `anonymous` request), `follow`
 * (301/302/303 as GET, 307/308 with body; final URL reported) and `manual` (the 3xx itself), `maxBytes`, abort signals, and
 * network errors for any other host. `network` plays the device's place: outside the university network ILIAS and Alma time out
 * without an answer, as they do there without eduVPN, offline every host does, and on a slow tunnel they answer late. Nothing
 * leaves the device.
 */
import type { Clock } from "@studium-autopilot/core";
import {
  ALMA_HOST,
  IDP_HOST,
  ILIAS_HOST,
  MENSA_HOST,
  UNI_WEB_HOST,
  UniError,
  hostOf,
  resolveUrl,
  type AbortSignalLike,
  type DownloadRequest,
  type DownloadResponse,
  type TextResponse,
  type Transport,
  type TransportRequest,
} from "@studium-autopilot/uni";
import { createAlmaServer } from "./alma/server";
import { demoDay } from "./dates";
import { utf8Bytes, utf8Length } from "./documents/bytes";
import type { DocumentRevision } from "./documents/files";
import { demoRequest, type DemoReply, type DemoServer } from "./http";
import { createMensaServer } from "./mensa";
import { createUniServers } from "./ilias/server";
import { websiteServer } from "./website";
import type { MensaScenario } from "./scenario";
import { almaOf, type DemoVariant } from "./variant";

/**
 * Where the demo device is: in the university network (or on eduVPN; the default), outside it without eduVPN, offline, or on a
 * slow tunnel into it (`slow`: ILIAS and Alma answer each request `SLOW_ANSWER_MS` late, a catch-up as long as one over eduVPN).
 * The app's web harness and screenshot builds choose it (`-saNetwork`); docs/demo.md.
 */
export type DemoNetwork = "open" | "outside" | "offline" | "slow";

/** How late ILIAS and Alma answer each request on the slow network: a pull's refresh then runs for some seconds. */
export const SLOW_ANSWER_MS = 1500;

/** The hosts the university closes to connections from outside its network since 13.11.2026. */
const CAMPUS_ONLY: ReadonlySet<string> = new Set([ILIAS_HOST, ALMA_HOST]);

export interface DemoTransportOptions {
  clock: Clock;
  /**
   * Writes a download to the caller's file reference (the app passes its file system). Without it the bytes are kept in
   * `files`, which is what tests use.
   */
  writeFile?: (destination: string, bytes: Uint8Array) => Promise<void>;
  /**
   * 1: the B180 chapter III slides in their first version, and the Alma timetable without this week's exceptions; 2 (default):
   * the second version, with pages 2–3 changed, and the B180 lecture cancelled and the E230 lecture moved. Start a fresh demo with
   * 1 and call `publishNewVersions()` after the first sync to show "neue Fassung · S. 2–3" and the timetable's changes.
   */
  documentRevision?: DocumentRevision;
  /** Asked before every request: where the device is right now (default "open"). */
  network?: () => DemoNetwork;
  /**
   * Off campus or offline, a request the app gives a limit for its first answer (`answerTimeoutMs`: a host it hasn't heard from
   * lately) waits that long before its timeout, as the device's transport would; on the slow network every request to ILIAS and
   * Alma waits `SLOW_ANSWER_MS`. The app passes its sleep, so a pull to refresh in the web harness takes the device's time.
   * Without it, and for a request without that limit, the timeout comes at once and nothing is late.
   */
  wait?: (ms: number) => Promise<void>;
  /**
   * The worst case (`worst.ts`) adds its session series to the Alma timetable, the edge case (`edge/`) its changes, the
   * real-size one (`large/`) its course to ILIAS; default the normal demo.
   */
  variant?: DemoVariant;
  /** How the Studierendenwerk fails (web harness only, `saMensa`); default it answers every canteen. */
  mensa?: MensaScenario;
}

export interface DemoTransport extends Transport {
  /** Downloads by destination, when no `writeFile` was given. */
  readonly files: ReadonlyMap<string, Uint8Array>;
  readonly documentRevision: DocumentRevision;
  /** Switches to revision 2: ILIAS now lists the new version of the B180 slides, Alma this week's exceptions. */
  publishNewVersions(): void;
}

const REDIRECTS = new Set([301, 302, 303, 307, 308]);
const MAX_HOPS = 20;

export function createDemoTransport(options: DemoTransportOptions): DemoTransport {
  let revision: DocumentRevision = options.documentRevision ?? 2;
  const day = () => demoDay(options.clock);
  const uni = createUniServers({ day, revision: () => revision, large: options.variant?.data === "large" });
  const servers: Readonly<Record<string, DemoServer>> = {
    [ILIAS_HOST]: uni.ilias,
    [IDP_HOST]: uni.idp,
    [ALMA_HOST]: createAlmaServer({ day, revision: () => revision, ...almaOf(options.variant) }),
    [MENSA_HOST]: createMensaServer({ day, ...(options.mensa ? { scenario: options.mensa } : {}) }),
    [UNI_WEB_HOST]: websiteServer,
  };
  const network = options.network ?? (() => "open");
  const jar = new Map<string, Map<string, string>>();
  const files = new Map<string, Uint8Array>();

  async function exchange(request: TransportRequest): Promise<{ reply: DemoReply; url: string }> {
    let url = request.url;
    let method = request.method;
    let body = request.body;
    for (let hop = 0; hop < MAX_HOPS; hop++) {
      if (request.signal?.aborted) throw new UniError("aborted", { host: hostOf(url) });
      const host = hostOf(url);
      const place = network();
      // No answer at all, as the closed network gives one; only a short first-answer limit is waited out (`wait`).
      if (place === "offline" || (place === "outside" && CAMPUS_ONLY.has(host))) {
        if (hop === 0 && options.wait && request.answerTimeoutMs !== undefined)
          await waitOut(options.wait, request.answerTimeoutMs, request.signal);
        throw new UniError(request.signal?.aborted ? "aborted" : "timeout", { host });
      }
      if (place === "slow" && hop === 0 && CAMPUS_ONLY.has(host) && options.wait)
        await waitOut(options.wait, SLOW_ANSWER_MS, request.signal);
      const server = url.startsWith("https://") ? servers[host] : undefined;
      if (!server) throw new UniError("network", { host });
      await Promise.resolve(); // answers arrive asynchronously, as from the network
      const reply = server(
        demoRequest(method, url, body, request.anonymous ? new Map() : (jar.get(host) ?? new Map())),
      );
      if (reply.setCookies && !request.anonymous) {
        const cookies = jar.get(host) ?? new Map<string, string>();
        for (const [name, value] of Object.entries(reply.setCookies)) cookies.set(name, value);
        jar.set(host, cookies);
      }
      const location = reply.headers.location;
      if (request.redirect === "manual" || !REDIRECTS.has(reply.status) || !location) return { reply, url };
      if (reply.status !== 307 && reply.status !== 308) {
        method = "GET";
        body = null;
      }
      url = resolveUrl(location, url) ?? location;
    }
    throw new UniError("network", { host: hostOf(url) });
  }

  const tooLarge = (url: string, bytes: number, max: number) => {
    if (bytes > max) throw new UniError("too-large", { host: hostOf(url), bytes });
  };

  return {
    files,
    get documentRevision() {
      return revision;
    },
    publishNewVersions() {
      revision = 2;
    },

    async text(request): Promise<TextResponse> {
      const { reply, url } = await exchange(request);
      const body = typeof reply.body === "string" ? reply.body : binaryText(reply.body);
      tooLarge(url, typeof reply.body === "string" ? utf8Length(body) : reply.body.length, request.maxBytes);
      return { status: reply.status, url, headers: { ...reply.headers }, body };
    },

    async download(request: DownloadRequest): Promise<DownloadResponse> {
      const { reply, url } = await exchange(request);
      const bytes = typeof reply.body === "string" ? utf8Bytes(reply.body) : reply.body;
      tooLarge(url, bytes.length, request.maxBytes);
      if (options.writeFile) await options.writeFile(request.destination, bytes);
      else files.set(request.destination, bytes);
      return { status: reply.status, url, headers: { ...reply.headers }, bytes: bytes.length, sha256: null };
    },

    async clearCookies(hosts) {
      for (const host of hosts) jar.delete(host);
    },
  };
}

/** `ms` of `wait`, or less when the caller aborts first. */
function waitOut(wait: (ms: number) => Promise<void>, ms: number, signal: AbortSignalLike | null): Promise<void> {
  if (!signal) return wait(ms);
  return new Promise((done) => {
    signal.addEventListener("abort", done);
    void wait(ms)
      .then(done, done)
      .finally(() => signal.removeEventListener("abort", done));
  });
}

/** Bytes as one character each, for a file fetched as text (never done by the app; kept lossless for tests). */
function binaryText(bytes: Uint8Array): string {
  let out = "";
  for (let i = 0; i < bytes.length; i += 4096) out += String.fromCharCode(...bytes.subarray(i, i + 4096));
  return out;
}
