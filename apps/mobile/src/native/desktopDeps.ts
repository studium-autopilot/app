/**
 * The Windows app only (docs/desktop.md): the web export's `AppStoreDeps` with the real things the main process holds behind the
 * bridge: the live university transport, the central data's GET (the iPhone's host and files only), the Postfach's two mail
 * connections, the two SQLite files, the secrets (DPAPI), the student's folder in Explorer and the text of its PDFs.
 *
 * "Fehlt etwas?" goes out through the main process too, once the student sends it, and the AI connector (`desktopConnector.ts`), from
 * the student's consent on. A PC has no attestation, so it links an assistant through a proof of work.
 *
 * The copy on the student's own server goes out there as well, only to an address they confirmed in the main process's window.
 *
 * What stays as on web for now: no sync between devices through iCloud (absent, so the app hides it, as in a binary without the
 * module). Our sync relay's backend (`desktopRelay.ts`) is the
 * main process's; its secrets are the main process's alone.
 * Demo mode works as everywhere, on its fake university.
 */
import { SUGGESTION_URL, type PostJson } from "@studium-autopilot/core";
import { serialDb, type Db } from "../data/db";
import { CONNECTOR_ORIGIN, type ConnectorDeps } from "../services/connector/deps";
import type { AppStoreDeps } from "../services/runtime";
import { WINDOW_SYNC_EVERY_MS, type DesktopBridge, type DesktopDb, type DesktopDbName } from "./desktopBridge";
import { desktopMirrorFetch } from "./mirrorHttp";
import { desktopConnectorHttp } from "./desktopConnector";
import { desktopCreation } from "./desktopCreation";
import { createDesktopFiles } from "./desktopFiles";
import { desktopMailSockets } from "./desktopMail";
import { desktopNotifier } from "./desktopNotifier";
import { deviceMarker, folderChoice } from "./folderChoice.web";
import { desktopSecrets } from "./desktopSecrets";
import { desktopTransport, unwrapWired } from "./desktopTransport";
import { openPlatform, relayPlatform, sealPlatform, sha256Bytes } from "./sealing";

export async function openDesktopDb(db: DesktopDb, name: DesktopDbName): Promise<Db> {
  const handle = await db.open(name);
  return serialDb({
    exec: (sql) => db.exec(handle, sql),
    run: (sql, params) => db.run(handle, sql, params),
    all: (sql, params) => db.all(handle, sql, params),
    get: (sql, params) => db.get(handle, sql, params),
    close: () => db.close(handle),
  });
}

/** The phones' `postJson` over the bridge, whose main process knows the one address and takes none. */
const desktopPost =
  ({ suggestions }: DesktopBridge): PostJson =>
  async (url, json) => {
    if (url !== SUGGESTION_URL) throw new Error("postJson: the receiver only");
    const status = await suggestions.send(json);
    if (status === null) throw new Error("postJson: not sent");
    return status;
  };

const nextTurn = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

const desktopConnector = (bridge: DesktopBridge): ConnectorDeps => ({
  origin: CONNECTOR_ORIGIN,
  http: desktopConnectorHttp(bridge.connector),
  attest: { supported: () => false, attest: async () => ({ kind: "unsupported" }) },
  proof: desktopCreation(relayPlatform, nextTurn),
  seal: sealPlatform,
  open: openPlatform,
  sha256: sha256Bytes,
});

/** The search index's `user_version` once this app reads PDFs; the versions before kept each PDF as one without text. */
const READS_PDFS = 1;

/** The search index; one from before the app read PDFs forgets its documents once, so the next indexing reads them. */
export async function openDesktopSearchDb(db: DesktopDb): Promise<Db> {
  const search = await openDesktopDb(db, "search");
  const row = await search.get<{ user_version: number }>("PRAGMA user_version");
  if ((row?.user_version ?? 0) < READS_PDFS)
    await search.transaction(async (tx) => {
      if (await tx.get("SELECT 1 FROM sqlite_master WHERE name = 'document'"))
        await tx.exec("DELETE FROM page; DELETE FROM document;");
      await tx.exec(`PRAGMA user_version = ${READS_PDFS}`);
    });
  return search;
}

/** The web deps (`expoDeps.web.ts`) made the Windows app's: the stand-ins the web harness needs are left out. */
export function createDesktopDeps(web: AppStoreDeps, bridge: DesktopBridge): AppStoreDeps {
  const { connector: _connector, mirror: _mirror, sync: _sync, ...rest } = web;
  return {
    ...rest,
    openDb: () => openDesktopDb(bridge.db, "app"),
    openSearchDb: () => openDesktopSearchDb(bridge.db),
    secrets: desktopSecrets(bridge.secrets),
    transport: desktopTransport(bridge.uni),
    centralGet: async (url) => unwrapWired(await bridge.central.get(url)),
    files: createDesktopFiles(bridge),
    ...(deviceMarker ? { deviceMarker } : {}),
    onFolderChange: (listener) => void folderChoice?.onChange?.(() => listener()),
    pageTexts: async (path) => (await bridge.files.pageTexts(path)) ?? "unavailable",
    connector: desktopConnector(bridge),
    mirror: { fetch: desktopMirrorFetch(bridge.mirror), confirm: (address) => bridge.mirror.confirm(address) },
    mailSockets: desktopMailSockets(bridge.mail),
    notifier: desktopNotifier(bridge.notifications),
    windowInFront: () => document.hasFocus(),
    appVersion: bridge.appVersion,
    postJson: desktopPost(bridge),
    // Versions before this one sent nothing and said nothing of it: what they kept waits for the student.
    olderRequestsStay: true,
    // No background task continues a sync the foreground budget would cut off: the refresh syncs the documents to the end.
    noBackgroundRefresh: true,
    // So documents arrive while the window stays open behind others, not only when it comes to the front.
    refreshWhileOpenEveryMs: 60_000,
    // Every restore from the taskbar, and every window that covered this one gone, is a foreground here.
    relayForegroundEveryMs: WINDOW_SYNC_EVERY_MS,
  };
}
