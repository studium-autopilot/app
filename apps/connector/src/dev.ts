/**
 * The dev Worker (`wrangler dev --env dev`): the production Worker with the demo world for what it would fetch (the demo's
 * central data and Studierendenwerk) and the demo token on `/mcp`. Linking, OAuth, uploads and the cron run exactly as in
 * production, on a local D1. Production never imports this file (`bundle.test.ts`).
 */
import { centralFromFiles, createMcpHandler, createMensaSource, PERSONAL } from "@studium-autopilot/connector";
import type { DemoCentralFiles } from "@studium-autopilot/connector/demo";
import { systemClock } from "@studium-autopilot/core";
import { createDemoTransport } from "@studium-autopilot/demo";
import angebote from "@studium-autopilot/demo/data/central-v1/angebote.json";
import quellen from "@studium-autopilot/demo/data/central-v1/quellen.json";
import semester from "@studium-autopilot/demo/data/central-v1/semester.json";
import termine from "@studium-autopilot/demo/data/central-v1/termine.json";
import veranstaltungen from "@studium-autopilot/demo/data/central-v1/veranstaltungen.json";
import { createSession } from "@studium-autopilot/uni";
import { createWorker, log, platform, VERSION, type Sources } from "./app";
import { devAuthenticator } from "./devStore";

const CENTRAL: DemoCentralFiles = {
  "termine.json": termine,
  "veranstaltungen.json": veranstaltungen,
  "semester.json": semester,
  "angebote.json": angebote,
  "quellen.json": quellen,
};

/** Built on the first request, as Workers want: nothing runs at module scope but definitions. */
let dev: { sources: Sources; demo: ReturnType<typeof createMcpHandler> } | null = null;
function devWorld() {
  if (dev) return dev;
  const transport = createDemoTransport({ clock: systemClock });
  const session = createSession({
    service: "mensa",
    transport,
    throttle: { acquire: async () => () => undefined },
    userAgent: `studium-autopilot-connector/${VERSION}`,
  });
  const sources: Sources = {
    central: centralFromFiles(CENTRAL, systemClock),
    mensa: createMensaSource({ session, clock: systemClock }),
  };
  dev = {
    sources,
    demo: createMcpHandler({
      ...PERSONAL,
      ...sources,
      auth: devAuthenticator(platform, systemClock, CENTRAL),
      clock: systemClock,
      version: VERSION,
      log,
    }),
  };
  return dev;
}

const isDemoCall = (url: string, authorization: string | null) =>
  new URL(url).pathname === "/mcp" && authorization?.trim() === "Bearer dev";

export default createWorker(
  () => devWorld().sources,
  async (request) => (isDemoCall(request.url, request.header("authorization")) ? devWorld().demo(request) : null),
);
/** The live channel's Durable Object, which workerd finds by its name here. */
export { SyncSpace } from "./syncSpace";
