/**
 * The central data in the Windows app (docs/desktop.md): the one request the renderer may ask for
 * besides the university and its mail servers, sent by the main process. Only the URLs `fetchCentralData` builds on
 * `CENTRAL_BASE_URL`: the manifest with its minute (`manifest.json?t=<digits>`) or a file the app reads with its version
 * (`<file>.json?v=<8 hex>`). A redirect is followed by hand, and only to such a URL, so the final URL passes the same check. As
 * the iPhone's plain GET (`expoTransport.ts`, packages/uni's `get`): no cookies (Node's fetch keeps none), no header but `accept`,
 * at most `CENTRAL_MAX_BYTES` read, an answer within 15 s and the whole request within 60 s. A failure is a `UniError` with the
 * host only; `fetchCentralData` takes any failure for offline, as on the phone.
 */
import { CENTRAL_BASE_URL, CENTRAL_FILE_NAMES, CENTRAL_MAX_BYTES, type HttpBytes } from "@studium-autopilot/core";
import { LIMITS, UniError, hostOf, type FetchLike } from "@studium-autopilot/uni";

type FetchResponseLike = Awaited<ReturnType<FetchLike>>;

export { CENTRAL_MAX_BYTES };
const TIMEOUT_MS = 60_000;
const MAX_HOPS = 5;
const REDIRECTS = new Set([301, 302, 303, 307, 308]);

const FILES = new Set<string>(CENTRAL_FILE_NAMES);
const REST = /^(manifest\.json\?t=[0-9]{1,12}|([a-z]{1,32}\.json)\?v=[0-9a-f]{8})$/;

/** Exactly a URL `fetchCentralData` builds: the manifest with its minute or a file it reads with its version. */
export function isCentralUrl(url: string): boolean {
  if (!url.startsWith(CENTRAL_BASE_URL)) return false;
  const match = REST.exec(url.slice(CENTRAL_BASE_URL.length));
  return match !== null && (match[2] === undefined || FILES.has(match[2]));
}

export interface CentralFetchDeps {
  /** Node's fetch in Electron's main process; called once per hop, each hop checked first. */
  fetch: FetchLike;
  /** Tests shorten them. */
  answerTimeoutMs?: number;
  timeoutMs?: number;
}

/** The answer's bytes, given up as soon as they are more than `maxBytes`; an urgent fix's files are read with it too (`pageUpdate/`). */
export async function readCapped(response: FetchResponseLike, host: string, maxBytes: number): Promise<Uint8Array> {
  const declared = Number(response.headers.get("content-length") ?? "");
  if (Number.isFinite(declared) && declared > maxBytes) {
    await response.body?.cancel().catch(() => undefined);
    throw new UniError("too-large", { host, bytes: declared });
  }
  if (!response.body) {
    const bytes = new Uint8Array(await response.arrayBuffer());
    if (bytes.length > maxBytes) throw new UniError("too-large", { host, bytes: bytes.length });
    return bytes;
  }
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done || !value) break;
    total += value.length;
    if (total > maxBytes) {
      await reader.cancel().catch(() => undefined);
      throw new UniError("too-large", { host, bytes: total });
    }
    chunks.push(value);
  }
  const out = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    out.set(chunk, offset);
    offset += chunk.length;
  }
  return out;
}

/** The main process's `centralGet`: only `isCentralUrl` addresses, on every hop. */
export function createCentralGet(deps: CentralFetchDeps): (url: string) => Promise<HttpBytes> {
  const answerMs = deps.answerTimeoutMs ?? LIMITS.firstAnswerTimeoutMs;
  const totalMs = deps.timeoutMs ?? TIMEOUT_MS;
  return async (url) => {
    const host = hostOf(url);
    if (!isCentralUrl(url)) throw new UniError("blocked-host", { host });
    const controller = new AbortController();
    let timedOut = false;
    const expire = () => {
      timedOut = true;
      controller.abort();
    };
    const total = setTimeout(expire, totalMs);
    let answer: ReturnType<typeof setTimeout> | null = setTimeout(expire, answerMs);
    try {
      let current = url;
      for (let hop = 0; ; hop++) {
        const response = await deps.fetch(current, {
          method: "GET",
          headers: { accept: "application/json" },
          body: null,
          redirect: "manual",
          credentials: "omit",
          signal: controller.signal,
        });
        if (answer !== null) clearTimeout(answer);
        answer = null;
        const location = REDIRECTS.has(response.status) ? response.headers.get("location") : null;
        if (location === null)
          return { status: response.status, bytes: await readCapped(response, host, CENTRAL_MAX_BYTES) };
        await response.body?.cancel().catch(() => undefined);
        const next = URL.canParse(location, current) ? new URL(location, current).href : "";
        if (hop + 1 >= MAX_HOPS || !isCentralUrl(next))
          throw new UniError("blocked-host", { host: next ? hostOf(next) : host });
        current = next;
      }
    } catch (error) {
      if (error instanceof UniError) throw error;
      throw new UniError(timedOut ? "timeout" : "network", { host });
    } finally {
      clearTimeout(total);
      if (answer !== null) clearTimeout(answer);
    }
  };
}
