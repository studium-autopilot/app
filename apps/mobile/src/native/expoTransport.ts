/**
 * The device's university transport: the package's fetch transport over expo/fetch (NSURLSession), cookies in its JS jar,
 * the ILIAS session kept in the Keychain across starts, downloads streamed through expo-file-system. Also the plain GET the
 * central data uses, and the JSON POST of "Fehlt etwas?".
 */
import { CENTRAL_MAX_BYTES, type Clock, type PostJson } from "@studium-autopilot/core";
import {
  createCookieJar,
  createFetchTransport,
  createKeptSession,
  type FetchLike,
  type FetchTransport,
  type SessionStore,
} from "@studium-autopilot/uni";
import { fetch } from "expo/fetch";
import type { AppFileSystem } from "./files";

export { CENTRAL_MAX_BYTES };

// The transport passes the signal of the platform's own AbortController; the package only types it by what it uses.
const expoFetch: FetchLike = (url, init) => fetch(url, { ...init, signal: init.signal as AbortSignal });

/** Long enough for a slow mobile network; after that the request counts as not sent. */
const POST_TIMEOUT_MS = 15_000;

/**
 * No cookies: the receiver needs none, and the university's must never travel there. HTTPS only and no redirect followed, so what
 * the student typed goes to the address the app names and nowhere a redirect points; a refusal throws, which counts as not sent.
 */
export const postJson: PostJson = async (url, json) => {
  if (!url.startsWith("https://")) throw new Error("postJson: https only");
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), POST_TIMEOUT_MS);
  try {
    const response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: json,
      credentials: "omit",
      redirect: "error",
      signal: controller.signal,
    });
    return response.status;
  } finally {
    clearTimeout(timer);
  }
};

export function createExpoTransport(files: AppFileSystem, clock: Clock, secrets: SessionStore): FetchTransport {
  const jar = createCookieJar();
  return createFetchTransport({
    fetch: expoFetch,
    jar,
    kept: createKeptSession({ jar, store: secrets, clock }),
    clock,
    openWriter: (destination) => files.openWriter(destination),
  });
}
