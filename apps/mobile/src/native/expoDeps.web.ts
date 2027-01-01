/**
 * Web harness only (`scripts/web-shot.mjs`): the `AppStoreDeps` of a desktop browser, so Playwright can drive the demo. SQLite
 * (sql.js), files and secrets live in memory and the live network is offline: demo mode brings its own fake university. With
 * `saNetwork` (web-shot `--network`) the live network is that fake university as seen from there, so a Uni-Login typed in the
 * first start meets a closed university network (`outside`) or none (`offline`). No widgets, mail sockets, iCloud Drive or PDF
 * page text; sync goes to a stand-in for iCloud in memory with `saSync` (web-shot `--sync`, `webSync.ts`). Notifications are
 * denied unless the page's query has `saNotifications=granted` (web-shot `--notifications granted`); then the system allows
 * them and planning them does nothing. With `silent` it never answers whether it does. The AI connector is a stand-in in memory (`webConnector.ts`, `saConnector`), sealing
 * with expo-crypto's web half (WebCrypto). The student's own server is a stand-in in memory too (`webMirror.ts`, `saMirror`), which
 * demo mode may push to. `saDemo=worst` (web-shot `--demo worst`) makes the demo the worst case, `saDemo=edge` (`--demo edge`)
 * the edge case and `saDemo=large` (`--demo large`) the real-size one (`AppStoreDeps.demoVariant`); the device's
 * `expoDeps.ts` never sets it. `saStudent=done` (web-shot `--demo done`) gives the demo the finished student instead,
 * imported here alone (the demo package's `./done` export), so only the web bundle holds it. The scenarios on
 * top of the demo (`AppStoreDeps.demoScenarios`) come from here alone too: `saCentral=paused|stale`
 * (web-shot `--central`), `saMensa` (`--mensa`) and `saMail` (`--mail`). Our sync relay is a stand-in in memory with `saRelay` (web-shot
 * `--relay`, `webRelay.ts`), App Attest included, never in the Windows app. `saCentral=bundled` (`--central bundled`, a page without the demo)
 * serves the bundled central data (`webCentral.ts`), so the first start has its interests step.
 *
 * Inside the Windows app (`apps/desktop`, its preload's `window.studiumDesktop`) the same page gets the real database, secrets,
 * files, university transport and central data's GET of the main process instead, without the stand-ins (`desktopDeps.ts`), and without the
 * scenarios or the finished student: a student's app never takes them from its address (D420).
 */
import { clockOn, systemClock } from "@studium-autopilot/core";
import { createDemoTransport, demoScenariosOf, demoVariantOf } from "@studium-autopilot/demo";
import { doneVariantOf } from "@studium-autopilot/demo/done";
import { UniError, type Transport } from "@studium-autopilot/uni";
import { openWebDb } from "../data/webDb";
import { relayDeps } from "../services/relay/deps";
import { storeFailureName } from "../services/relay/keeper";
import type { AppStoreDeps } from "../services/runtime";
import { readLaunchArgs } from "../runtime/launchArgs";
import { appAttestProof } from "./appAttestProof";
import { memorySecretStore } from "./credentials";
import type { NotificationPermission } from "./notifier";
import { desktopBridge } from "./desktopBridge";
import { createDesktopDeps } from "./desktopDeps";
import { openPlatform, relayPlatform, sealPlatform, sha256Bytes } from "./sealing";
import { bundledCentralGet } from "./webCentral";
import { WEB_CONNECTOR_STARTS, webConnector, type WebConnectorStart } from "./webConnector";
import { createWebMirror, WEB_MIRROR_STARTS, type WebMirrorStart } from "./webMirror";
import { createWebNotion, WEB_NOTION_STARTS, type WebNotionStart } from "./webNotion";
import { desktopScreens } from "./desktopPlatform";
import { holdNotionReturn } from "../runtime/notionReturn";
import { WEB_RELAY_STARTS, webRelay, type WebRelayStart } from "./webRelay";
import { WEB_SYNC_STARTS, webSync, type WebSyncStart } from "./webSync";
import { createWebFiles } from "./webFiles";

const offline = (url: string) => new UniError("network", { host: new URL(url).host });

const offlineTransport: Transport = {
  text: async (request) => {
    throw offline(request.url);
  },
  download: async (request) => {
    throw offline(request.url);
  },
  clearCookies: async () => undefined,
};

async function sha256(bytes: Uint8Array): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", bytes as Uint8Array<ArrayBuffer>);
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

export function createExpoDeps(): AppStoreDeps {
  const { date: day, network } = readLaunchArgs();
  const clock = day ? clockOn(day) : systemClock;
  const utf8 = new TextDecoder();
  const query = new URLSearchParams(typeof window === "undefined" ? "" : window.location.search);
  const allowed = query.get("saNotifications");
  const permission: Promise<NotificationPermission> =
    allowed === "silent" ? new Promise(() => undefined) : Promise.resolve(allowed === "granted" ? "granted" : "denied");
  const start = query.get("saConnector");
  const connectorStart = start !== null && WEB_CONNECTOR_STARTS.includes(start) ? (start as WebConnectorStart) : null;
  const syncStart = query.get("saSync");
  const mirrorStart = query.get("saMirror");
  const mirror = createWebMirror(
    (WEB_MIRROR_STARTS as readonly string[]).includes(mirrorStart ?? "") ? (mirrorStart as WebMirrorStart) : "up",
  );
  const notionStart = query.get("saNotion") ?? "";
  const notion = createWebNotion(
    (WEB_NOTION_STARTS as readonly string[]).includes(notionStart) ? (notionStart as WebNotionStart) : "up",
    holdNotionReturn,
  );
  const sync = (WEB_SYNC_STARTS as readonly string[]).includes(syncStart ?? "")
    ? webSync(syncStart as WebSyncStart, clock)
    : null;
  const desktop = desktopBridge();
  const secrets = memorySecretStore();
  const relayStart = query.get("saRelay");
  const relayStandIn =
    !desktop && (WEB_RELAY_STARTS as readonly string[]).includes(relayStart ?? "")
      ? webRelay(relayStart as WebRelayStart, relayPlatform, secrets, clock)
      : null;
  // The page stands in for an iPhone: its App Attest is the stand-in's, through the iPhone's provider.
  const relay = relayStandIn
    ? relayDeps({
        http: relayStandIn.http,
        platform: relayPlatform,
        creation: appAttestProof(relayPlatform, relayStandIn.attest),
        secrets,
        clock,
        onError: (error) =>
          console.error("Studium Autopilot: the relay's secret could not be kept:", storeFailureName(error)),
        log: (line) => console.info(`Studium Autopilot: ${line}`),
      })
    : null;
  const scenarios = desktop ? null : demoScenariosOf((name) => query.get(name));
  // The finished student only in the harness, as the scenarios; `saDemo`'s variants still reach the Windows app (its own program).
  const variant = (desktop ? null : doneVariantOf(query.get("saStudent"))) ?? demoVariantOf(query.get("saDemo"));
  const web: AppStoreDeps = {
    clock,
    openDb: () => openWebDb(),
    openSearchDb: () => openWebDb(),
    secrets,
    transport: network ? createDemoTransport({ clock, network: () => network }) : offlineTransport,
    centralGet:
      !desktop && query.get("saCentral") === "bundled"
        ? bundledCentralGet(sha256)
        : async (url) => {
            throw offline(url);
          },
    sha256,
    utf8: (bytes) => utf8.decode(bytes),
    files: createWebFiles(sha256),
    notifier: {
      permission: () => permission,
      request: () => permission,
      replaceScheduled: async () => undefined,
      present: async () => undefined,
    },
    random: () => (crypto.getRandomValues(new Uint32Array(1))[0] as number) / 0x1_0000_0000,
    inForeground: () => true,
    appVersion: "web",
    connector: webConnector(clock, connectorStart, { seal: sealPlatform, open: openPlatform, sha256: sha256Bytes }),
    mirror: { fetch: mirror.fetch, standIn: true },
    // The Windows app has none yet; the harness shows its fallback.
    ...(desktopScreens() ? {} : { notion: notion.deps }),
    ...(network ? { demoNetwork: network } : {}),
    ...(variant && variant.data !== "normal" ? { demoVariant: variant } : {}),
    ...(sync ? { sync } : {}),
    ...(relay ?? {}),
    ...(scenarios ? { demoScenarios: scenarios } : {}),
  };
  return desktop ? createDesktopDeps(web, desktop) : web;
}
