/**
 * The app's pages come from its own scheme, `app://studium/`, served from the web export on disk (`dist/web`): a real origin for
 * Expo's absolute asset paths, no `file://` page that could read the disk, and a Content-Security-Policy that lets the page load
 * only its own code and talk only to itself (the university goes through the main process). A path the export doesn't have is a
 * route of the app: `index.html`, which expo-router reads it from.
 */
import { join, normalize, relative, isAbsolute, extname, sep } from "node:path";
import { stat } from "node:fs/promises";
import { pathToFileURL } from "node:url";

export const APP_SCHEME = "app";
export const APP_ORIGIN = `${APP_SCHEME}://studium`;

export const CONTENT_SECURITY_POLICY = [
  "default-src 'self'",
  "script-src 'self'",
  // react-native-web writes its styles into a <style> element at run time.
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self' data:",
  // blob: is the page's own memory: "Datei hinzufügen" reads the file the chooser gave through its blob: address.
  "connect-src 'self' blob:",
  "media-src 'self' blob:",
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'none'",
  "frame-src 'none'",
  "frame-ancestors 'none'",
].join("; ");

/** The file of the export a request path names, or null for a route (then `index.html`); never a file outside the export. */
export function exportFile(root: string, pathname: string): string | null {
  let decoded: string;
  try {
    decoded = decodeURIComponent(pathname);
  } catch {
    return null;
  }
  if (decoded.includes("\0") || decoded.includes("\\") || decoded.includes(":")) return null;
  const full = normalize(join(root, decoded));
  const inside = relative(root, full);
  if (inside === "" || inside === ".." || inside.startsWith(`..${sep}`) || isAbsolute(inside)) return null;
  return extname(full) ? full : null;
}

/** What the files of a fixed page are, which are served from memory; a web export holds no other kinds. */
const CONTENT_TYPES: Readonly<Record<string, string>> = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".ttf": "font/ttf",
  ".wasm": "application/wasm",
};

export interface Fetcher {
  fetch(url: string): Promise<Response>;
}

/**
 * The protocol handler: the export's file, or `index.html` for a route, each with the CSP. `fixed` gives the files of an urgent fix
 * (`pageUpdate/store.ts`) while the window shows one: then only they are served, under the same rules. In a build that takes no launch switches
 * (`launch.ts`) a page is never served with a query: the web harness's switches are read from the page's address, and a page that
 * put one there itself (`history.replaceState`) and reloads would otherwise start in demo mode or on another date.
 */
export function serveExport(
  root: string,
  net: Fetcher,
  switches: boolean,
  fixed: () => ReadonlyMap<string, Uint8Array> | null = () => null,
): (request: Request) => Promise<Response> {
  return async (request) => {
    const url = new URL(request.url);
    if (url.host !== "studium") return new Response(null, { status: 404 });
    const candidate = exportFile(root, url.pathname);
    const files = fixed();
    const named = candidate === null ? "" : relative(root, candidate).split(sep).join("/");
    const isFile =
      candidate !== null && (files ? files.has(named) : (await stat(candidate).catch(() => null))?.isFile() === true);
    if (candidate !== null && !isFile && !candidate.endsWith(".html")) return new Response(null, { status: 404 });
    const file = isFile && candidate ? candidate : join(root, "index.html");
    if (!switches && url.search !== "" && file.endsWith(".html")) return new Response(null, { status: 404 });
    const response = files
      ? new Response(files.get(isFile ? named : "index.html") as Uint8Array<ArrayBuffer> | undefined, {
          headers: { "content-type": CONTENT_TYPES[extname(file)] ?? "application/octet-stream" },
        })
      : await net.fetch(pathToFileURL(file).href);
    const headers = new Headers(response.headers);
    headers.set("Content-Security-Policy", CONTENT_SECURITY_POLICY);
    headers.set("X-Content-Type-Options", "nosniff");
    return new Response(response.body, { status: response.status, headers });
  };
}
