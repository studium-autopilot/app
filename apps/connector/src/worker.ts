/**
 * The production Worker (`wrangler.toml`'s top level). It imports nothing of the demo: there is no flag that could make it serve
 * the demo student, because the code isn't in its bundle (`bundle.test.ts`). Central data comes from GitHub Pages, the meal plans
 * and opening hours from the Studierendenwerk with the app's readers (Philip, 23.11.2026), through `mensaTransport`'s exact URLs.
 * It exports `default` and the Durable Object's class alone: workerd reads every named export of the main module as an entrypoint
 * and refuses to start when one isn't (`bundle.test.ts`).
 */
import { centralFromFetch, createMensaSource } from "@studium-autopilot/connector";
import { systemClock } from "@studium-autopilot/core";
import { createSession, THROTTLE } from "@studium-autopilot/uni";
import { createWorker, platform, VERSION, type Sources } from "./app";
import { centralGet, MENSA_RUNNING_MS, mensaStarts, mensaTransport, mensaUserAgent } from "./outbound";

const hex = (bytes: Uint8Array) => Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");

let sources: Sources | null = null;
function productionSources(): Sources {
  if (sources) return sources;
  const fetcher = (input: string, init: RequestInit) => fetch(input, init);
  const sleep = (ms: number) => new Promise<void>((resume) => setTimeout(resume, ms));
  const session = createSession({
    service: "mensa",
    transport: mensaTransport(fetcher),
    // Never the app's queue: a request queued in workerd behind another request's fetch is cancelled as hung (`mensaStarts`).
    throttle: mensaStarts(THROTTLE.mensa.spacingMs, { clock: systemClock, sleep }),
    userAgent: mensaUserAgent(VERSION),
  });
  sources = {
    central: centralFromFetch({
      get: centralGet(fetcher),
      sha256: async (bytes) => hex(await platform.crypto.sha256(bytes)),
      utf8: (bytes) => platform.utf8Decode(bytes),
      clock: systemClock,
    }),
    mensa: createMensaSource({ session, clock: systemClock, runningMs: MENSA_RUNNING_MS }),
  };
  return sources;
}

export default createWorker(productionSources);
/** The live channel's Durable Object, which workerd finds by its name here. */
export { SyncSpace } from "./syncSpace";
