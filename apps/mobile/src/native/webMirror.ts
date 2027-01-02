/**
 * A stand-in for the student's WebDAV server, in memory: what the web harness shows and what the app tests push to. It answers as
 * rclone's and Nextcloud's WebDAV do for the requests the app sends (MKCOL, PUT, HEAD, GET, DELETE): 401 without the right Basic
 * credentials, 409 for a PUT into a folder that doesn't exist, 405 for MKCOL on one that does, 507 when full. `saMirror` (web-shot
 * `--mirror`) sets how it behaves from the start: as it should (`up`), unreachable (`offline`: no network, and so a tailnet server
 * while eduVPN is on), full (`full`), with another password than the one typed (`login`), already holding another device's copy
 * (`other-device`), or taking 1.5 s per upload, so a push can be seen half done (`slow`). `state` changes it later (tests).
 */
import { basicAuthorization, type MirrorFetch } from "./mirrorHttp";

export const WEB_MIRROR_STARTS = ["up", "offline", "full", "login", "other-device", "slow"] as const;
export type WebMirrorStart = (typeof WEB_MIRROR_STARTS)[number];

/** What the harness's steps type into the sheet. */
export const WEB_MIRROR_LOGIN = {
  address: "https://dav.example.org/ablage/",
  user: "student",
  password: "app-passwort",
} as const;

export interface WebMirrorServer {
  readonly address: string;
  /** Files by path below the address (`studium-autopilot/blobs/…`), and the folders ("" is the address itself). */
  readonly files: Map<string, Uint8Array>;
  readonly folders: Set<string>;
  /** Every request that reached it, as method and path below the address. */
  readonly requests: string[];
  state: WebMirrorStart | "redirect";
  fetch: MirrorFetch;
}

const decoder = new TextDecoder();
const encoder = new TextEncoder();

/** Another device's manifest, as one would have written it. */
const OTHER_MANIFEST = '{"format":1,"writer":"anderes-geraet","pending":0,"files":[]}\n';

export function createWebMirror(
  start: WebMirrorStart = "up",
  login: { address: string; user: string; password: string } = WEB_MIRROR_LOGIN,
): WebMirrorServer {
  const { address } = login;
  const files = new Map<string, Uint8Array>();
  const folders = new Set<string>([""]);
  if (start === "other-device") {
    folders.add("studium-autopilot/").add("studium-autopilot/blobs/");
    files.set("studium-autopilot/manifest.json", encoder.encode(OTHER_MANIFEST));
  }
  const requests: string[] = [];
  const expected = basicAuthorization(login.user, start === "login" ? `${login.password}-anders` : login.password);
  const parentOf = (path: string) => path.replace(/[^/]+\/?$/, "");
  const server: WebMirrorServer = {
    address,
    files,
    folders,
    requests,
    state: start,
    async fetch(url, init) {
      if (server.state === "offline") throw new TypeError("Network request failed");
      if (init.redirect !== "error" || init.credentials !== "omit")
        throw new Error("the app must refuse redirects and cookies");
      if (server.state === "redirect") throw new TypeError("redirect mode is set to error");
      if (!url.startsWith(address)) throw new TypeError("Network request failed");
      const path = url.slice(address.length);
      requests.push(`${init.method} ${path}`);
      const answer = (status: number, body = "", size?: number) => ({
        status,
        url,
        headers: { get: (name: string) => (name === "content-length" && size !== undefined ? String(size) : null) },
        text: async () => body,
      });
      if (init.headers.authorization !== expected) return answer(401);
      switch (init.method) {
        case "MKCOL":
          if (folders.has(path) || files.has(path)) return answer(405);
          if (!folders.has(parentOf(path))) return answer(409);
          folders.add(path);
          return answer(201);
        case "PUT": {
          if (server.state === "full" && path.startsWith("studium-autopilot/blobs/")) return answer(507);
          if (!folders.has(parentOf(path))) return answer(409);
          if (server.state === "slow") await new Promise((resolve) => setTimeout(resolve, 1_500));
          const existed = files.has(path);
          files.set(path, typeof init.body === "string" ? encoder.encode(init.body) : (init.body ?? new Uint8Array()));
          return answer(existed ? 204 : 201);
        }
        case "HEAD":
          return answer(files.has(path) || folders.has(path) ? 200 : 404, "", files.get(path)?.length);
        case "GET": {
          const bytes = files.get(path);
          return bytes ? answer(200, decoder.decode(bytes)) : answer(404);
        }
        case "DELETE": {
          if (files.delete(path)) return answer(204);
          if (!folders.has(path)) return answer(404);
          for (const key of [...files.keys()]) if (key.startsWith(path)) files.delete(key);
          for (const key of [...folders]) if (key.startsWith(path)) folders.delete(key);
          return answer(204);
        }
      }
    },
  };
  return server;
}
