/**
 * The way to the student's own server: `mirrorHttp`'s sender over Node's `https`. Unlike Node's fetch, it takes certificate
 * authorities for its own connections only, here Windows' beside Node's: a home server's own authority counts once the student
 * trusts it in Windows, as on an iPhone. The university, the mail and our own hosts stay with Node's (docs/desktop.md).
 */
import { Agent, request } from "node:https";
import type { LookupFunction } from "node:net";
import { createSecureContext, getCACertificates } from "node:tls";
import type { MirrorFetch } from "@studium-autopilot/bridge/mirror";
import { MIRROR_MAX_BYTES } from "@studium-autopilot/uni";

/** An idle connection closes after this, before a server does it in the middle of the next request; Node's fetch has the same. */
const IDLE_MS = 4000;

export const windowsAuthorities = (): string[] => [...getCACertificates("default"), ...getCACertificates("system")];

/** `authorities` is read at the first request (there are hundreds); `lookup` is the tests'. */
export function ownServerFetch(authorities: () => string[], lookup?: LookupFunction): MirrorFetch {
  let agent: Agent | undefined;
  return (url, { method, headers, body, signal }) =>
    new Promise((resolve, reject) => {
      agent ??= new Agent({
        keepAlive: true,
        timeout: IDLE_MS,
        secureContext: createSecureContext({ ca: authorities() }),
        ...(lookup ? { lookup } : {}),
      });
      const sent = request(url, { agent, method, headers, signal }, (response) => {
        const status = response.statusCode ?? 0;
        if (status >= 300 && status < 400) {
          response.destroy();
          reject(new Error("redirect"));
          return;
        }
        const text = async () => {
          const chunks: Buffer[] = [];
          let length = 0;
          for await (const chunk of response as AsyncIterable<Buffer>) {
            length += chunk.length;
            if (length > MIRROR_MAX_BYTES) throw new Error("answer too large");
            chunks.push(chunk);
          }
          return new TextDecoder().decode(Buffer.concat(chunks));
        };
        resolve({
          status,
          url,
          headers: {
            get: (name) => {
              const value = response.headers[name];
              return typeof value === "string" ? value : null;
            },
          },
          text,
          // Read to its end, mostly empty: then the connection takes the next request.
          body: { cancel: async () => void (await text()) },
        });
      });
      sent.on("error", reject);
      sent.end(body);
    });
}
