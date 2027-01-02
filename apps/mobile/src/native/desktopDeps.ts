/**
 * The Windows app only (docs/desktop.md): the web export's `AppStoreDeps` with the real things the main process holds behind the
 * bridge: the live university transport, the central data's GET (the iPhone's host and files only), the Postfach's two mail
 * connections, the two SQLite files, the secrets (DPAPI), the student's folder in Explorer, the text of its PDFs and our sync relay,
 * whose secrets are the main process's alone (`desktopRelay.ts`, `desktopRelayKeeper.ts`).
 *
 * What stays as on web for now, so nothing leaves the PC but requests to the university, its mail servers, the central data and,
 * once the student agreed, the relay:
 * no "Fehlt etwas?", notifications denied, no AI connector, no mirror to the student's server and no iCloud (each absent, so the
 * app hides or disables them, as in a binary without the module).
 * Demo mode works as everywhere, on its fake university.
 */
import { serialDb, type Db } from "../data/db";
import type { AppStoreDeps } from "../services/runtime";
import { WINDOW_SYNC_EVERY_MS, type DesktopBridge, type DesktopDb, type DesktopDbName } from "./desktopBridge";
import { createDesktopFiles } from "./desktopFiles";
import { desktopMailSockets } from "./desktopMail";
import { desktopRelay } from "./desktopRelay";
import { desktopRelayKeeper } from "./desktopRelayKeeper";
import { desktopSecrets } from "./desktopSecrets";
import { desktopTransport, unwrapWired } from "./desktopTransport";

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
    pageTexts: async (path) => (await bridge.files.pageTexts(path)) ?? "unavailable",
    mailSockets: desktopMailSockets(bridge.mail),
    appVersion: "windows",
    // No background task continues a sync the foreground budget would cut off: the refresh syncs the documents to the end.
    noBackgroundRefresh: true,
    // So documents arrive while the window stays open behind others, not only when it comes to the front.
    refreshWhileOpenEveryMs: 60_000,
    // Every restore from the taskbar, and every window that covered this one gone, is a foreground here.
    relayForegroundEveryMs: WINDOW_SYNC_EVERY_MS,
    relay: desktopRelay(bridge.relay),
    relaySetup: desktopRelayKeeper(bridge.relay),
  };
}
