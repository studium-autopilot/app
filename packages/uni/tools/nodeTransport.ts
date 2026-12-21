/**
 * The package's fetch transport on Node's fetch, for the live canary on a server, never the app: the same redirect handling and
 * cookie jar as on the device, with downloads written to a plain file path. Node's fetch, like expo/fetch, returns a 3xx with its
 * Location for `redirect: "manual"`.
 */
import { createWriteStream } from "node:fs";
import { createCookieJar, createFetchTransport, type ByteWriter, type FetchTransport } from "../src/index";

function fileWriter(path: string): ByteWriter {
  const file = createWriteStream(path);
  return {
    write: (bytes) => new Promise((done, fail) => void file.write(bytes, (error) => (error ? fail(error) : done()))),
    close: () => new Promise((done) => void file.end(() => done())),
  };
}

export function createNodeTransport(): FetchTransport {
  return createFetchTransport({
    // The signal comes from Node's own AbortController; the package only types it by what it uses.
    fetch: (url, init) =>
      fetch(url, {
        method: init.method,
        headers: init.headers,
        redirect: init.redirect,
        credentials: init.credentials,
        ...(init.body !== null ? { body: init.body } : {}),
        signal: init.signal as AbortSignal,
      }),
    jar: createCookieJar(),
    clock: { now: () => Date.now() },
    openWriter: async (destination) => fileWriter(destination),
  });
}
