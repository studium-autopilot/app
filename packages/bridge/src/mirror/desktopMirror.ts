/**
 * The Windows app only (docs/desktop.md): the page's `MirrorFetch` over the bridge. The main process sends the request, by the same
 * rules as `mirrorHttp` and only to an address the student confirmed in its own window; the caller's abort becomes an `abort` call.
 */
import type { DesktopMirror } from "../desktopBridge";
import type { MirrorFetch } from "./mirrorHttp";

let nextId = 1;

export function desktopMirrorFetch(mirror: DesktopMirror): MirrorFetch {
  return async (url, { method, headers, body, signal }) => {
    if (signal.aborted) throw new Error("aborted");
    const id = nextId++;
    const onAbort = () => void mirror.abort(id);
    signal.addEventListener("abort", onAbort);
    try {
      const answer = await mirror.send(id, { method, url, headers, ...(body !== undefined ? { body } : {}) });
      if (!answer) throw new Error("no answer");
      const { size } = answer;
      return {
        status: answer.status,
        url,
        headers: { get: (name) => (name === "content-length" && size !== undefined ? String(size) : null) },
        text: async () => answer.body,
      };
    } finally {
      signal.removeEventListener("abort", onAbort);
    }
  };
}
