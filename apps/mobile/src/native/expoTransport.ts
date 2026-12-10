/**
 * The device's university transport: the package's fetch transport over expo/fetch (NSURLSession), cookies in its JS jar,
 * downloads streamed through expo-file-system. Also the plain GET the central data uses, and the JSON POST of "Fehlt etwas?".
 */
import type { Clock, PostJson } from "@studium-autopilot/core";
import { createCookieJar, createFetchTransport, type FetchLike, type FetchTransport } from "@studium-autopilot/uni";
import { fetch } from "expo/fetch";
import type { AppFileSystem } from "./files";

/** The central data's largest file is 1.5 MB; anything far beyond is not the export. */
export const CENTRAL_MAX_BYTES = 4 * 1024 * 1024;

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

export function createExpoTransport(files: AppFileSystem, clock: Clock): FetchTransport {
  return createFetchTransport({ fetch: expoFetch, jar: createCookieJar(), clock, openWriter: (destination) => files.openWriter(destination) });
}
