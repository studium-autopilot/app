/**
 * The Windows app only (docs/desktop.md): the live university `Transport` over the bridge. The request crosses to the main
 * process, which sends it through its own sessions (allowlist, throttles, cookies, login rules); a refusal or failure there comes
 * back as data and is thrown here as the `UniError` the session above expects. The caller's abort signal becomes an `abort` call.
 */
import { UniError, hostOf, type Transport, type TransportRequest } from "@studium-autopilot/uni";
import type { DesktopUni, WireDownload, WireRequest, Wired } from "./desktopBridge";

let nextId = 1;

/** The value of a bridge call, or the `UniError` the main process reported, thrown here. */
export function unwrapWired<T>(result: Wired<T>): T {
  if (result.ok) return result.value;
  const { kind, host, status } = result.error;
  throw new UniError(kind, { host, ...(status === null ? {} : { status }) });
}

/** The requests waiting for the main process's word that an answer arrives, by id; one listener per bridge. */
const waiting = new WeakMap<DesktopUni, Map<number, () => void>>();

function answersOf(uni: DesktopUni): Map<number, () => void> {
  let byId = waiting.get(uni);
  if (!byId) {
    const map = new Map<number, () => void>();
    uni.onAnswered((id) => map.get(id)?.());
    waiting.set(uni, (byId = map));
  }
  return byId;
}

/**
 * One request over the bridge. Its `signal` and `onAnswer` can't cross: an abort becomes an `abort` call, and the main process's
 * `onAnswered` with this request's id calls `onAnswer` (with the request's URL), so the session above learns the host answers
 * while a large file still arrives (packages/uni `hostContact.ts`).
 */
async function run<T>(
  uni: DesktopUni,
  request: TransportRequest,
  start: (id: number, wire: WireRequest) => Promise<Wired<T>>,
): Promise<T> {
  const { signal, onAnswer, ...wire } = request;
  if (signal?.aborted) throw new UniError("aborted", { host: hostOf(request.url) });
  const id = nextId++;
  const onAbort = () => void uni.abort(id);
  signal?.addEventListener("abort", onAbort);
  const answers = onAnswer ? answersOf(uni) : null;
  answers?.set(id, () => onAnswer?.(request.url));
  try {
    return unwrapWired(await start(id, wire));
  } finally {
    answers?.delete(id);
    signal?.removeEventListener("abort", onAbort);
  }
}

export function desktopTransport(uni: DesktopUni): Transport {
  return {
    text: (request) => run(uni, request, (id, wire) => uni.text(id, wire)),
    download: (request) => run(uni, request, (id, wire) => uni.download(id, wire as WireDownload)),
    clearCookies: (hosts) => uni.clearCookies([...hosts]),
  };
}
