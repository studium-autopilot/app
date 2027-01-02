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

/**
 * The one file with another policy: the worker that draws the first start (`groundWorker.ts` in apps/mobile). Skia is WebAssembly,
 * which the page may not run. A worker goes by the policy of its own file, so this one may, and nothing else: it has no page, no
 * bridge to the main process, still no `eval`, and reads only files of the app. Opened as a page or loaded by one it gains nothing.
 */
export const DRAWING_POLICY = ["default-src 'none'", "script-src 'self' 'wasm-unsafe-eval'", "connect-src 'self'"].join(
  "; ",
);
const DRAWING = /^\/_expo\/static\/js\/web\/groundWorker-[0-9a-f]+\.js$/;

/**
 * Windows' own face, which the first start's words are drawn with: Skia takes the file, and the app may not bring one along. Each
 * name stands for one file; nothing of a request goes into a path.
 */
const SYSTEM_FONTS: Readonly<Record<string, string>> = {
  "/_system/segoe-ui.ttf": "segoeui.ttf",
  "/_system/segoe-ui-semibold.ttf": "seguisb.ttf",
};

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

export interface Fetcher {
  fetch(url: string): Promise<Response>;
}

/**
 * The protocol handler: the export's file, or `index.html` for a route, each with its policy, and the system's face from
 * `fonts`. In a build that takes no launch switches
 * (`launch.ts`) a page is never served with a query: the web harness's switches are read from the page's address, and a page that
 * put one there itself (`history.replaceState`) and reloads would otherwise start in demo mode or on another date.
 */
export function serveExport(
  root: string,
  fonts: string,
  net: Fetcher,
  switches: boolean,
): (request: Request) => Promise<Response> {
  return async (request) => {
    const url = new URL(request.url);
    if (url.host !== "studium") return new Response(null, { status: 404 });
    const font = Object.hasOwn(SYSTEM_FONTS, url.pathname) ? SYSTEM_FONTS[url.pathname] : undefined;
    const candidate = font ? join(fonts, font) : exportFile(root, url.pathname);
    const isFile = candidate !== null && (await stat(candidate).catch(() => null))?.isFile() === true;
    if (candidate !== null && !isFile && !candidate.endsWith(".html")) return new Response(null, { status: 404 });
    const file = isFile && candidate ? candidate : join(root, "index.html");
    if (!switches && url.search !== "" && file.endsWith(".html")) return new Response(null, { status: 404 });
    const response = await net.fetch(pathToFileURL(file).href);
    const headers = new Headers(response.headers);
    headers.set("Content-Security-Policy", DRAWING.test(url.pathname) ? DRAWING_POLICY : CONTENT_SECURITY_POLICY);
    headers.set("X-Content-Type-Options", "nosniff");
    return new Response(response.body, { status: response.status, headers });
  };
}
