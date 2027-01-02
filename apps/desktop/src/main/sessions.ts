/**
 * What every Electron session of the app gets before a page loads in it: no permission (camera, notifications, …) is granted or
 * reported as granted, and no spellcheck dictionary is ever downloaded. A session made after `ready` (`session.fromPartition`,
 * a library's own) is set up as Electron creates it (`session-created`, listened to from before `ready`, so the default session
 * is caught there too where Electron announces it); the default session is set up by name once `ready` fired, before the app's
 * own start runs.
 *
 * Dictionaries: on Windows, Electron fetches Hunspell dictionaries from Google's CDN (`redirector.gvt1.com`) into the profile's
 * `Dictionaries` folder for each spellchecker language Windows' own spellchecker lacks, and some versions do it even with
 * `spellcheck: false` in the window (electron/electron#55408). The app spellchecks nothing and promises to reach only the
 * university, the Studierendenwerk and GitHub Pages (docs/desktop.md › Sessions), so the download address points at a port of
 * this PC that Chromium refuses to connect to (1, on its list of unsafe ports), the language list is empty and the
 * spellchecker is off.
 *
 * Proxy: Chromium looks for a proxy script on its own (WPAD: a DHCP query, then DNS lookups of `wpad`, with UDP connects
 * to Google's public DNS that test IPv6 reachability) and would fetch the script from whatever host answers `wpad` on the
 * student's network. Only the app's own pages (`app://`, and the export's `file://` behind it) go through Chromium's network
 * stack; the university, the central data and mail go through Node's fetch and sockets, which never read Chromium's proxy
 * setting. So `--no-proxy-server`, appended before `ready`, loses nothing and leaves Chromium no lookup at all.
 */
import type { Session } from "electron";

/** The part of Electron's `Session` the setup uses. */
export type AppSession = Pick<
  Session,
  | "setPermissionRequestHandler"
  | "setPermissionCheckHandler"
  | "setSpellCheckerDictionaryDownloadURL"
  | "setSpellCheckerLanguages"
  | "setSpellCheckerEnabled"
>;

/** The part of Electron's `app` the setup uses. */
export interface SessionSource {
  commandLine: { appendSwitch(name: string, value?: string): void };
  on(event: "session-created", listener: (session: AppSession) => void): unknown;
  whenReady(): Promise<unknown>;
}

/** Where a dictionary download would go: this PC, on a port Chromium never connects to. Electron appends the file name. */
export const NO_DICTIONARIES_URL = "http://127.0.0.1:1/";

export function setUpSession(session: AppSession): void {
  session.setPermissionRequestHandler((_contents, _permission, decide) => decide(false));
  session.setPermissionCheckHandler(() => false);
  // The address first: setting languages may start a download.
  session.setSpellCheckerDictionaryDownloadURL(NO_DICTIONARIES_URL);
  session.setSpellCheckerLanguages([]);
  session.setSpellCheckerEnabled(false);
}

/**
 * Chromium's switches the app appends before `ready`, each with its value: Chromium reads them as it starts. `lang`: the app speaks
 * German whatever Windows' display language, so the browser's own date and time fields (`DateTimeRow.web.tsx`) read and show
 * `TT.MM.JJJJ` and 24 hours, as the rest of the app does, not `MM/DD/YYYY` and AM/PM on an English Windows.
 */
export const CHROMIUM_SWITCHES: readonly (readonly [name: string, value?: string])[] = [
  ["no-proxy-server"],
  ["lang", "de-DE"],
];

/** Call before `ready`; resolves once the default session is set up, which is when the app may start. */
export async function setUpEverySession(app: SessionSource, defaultSession: () => AppSession): Promise<void> {
  for (const [name, value] of CHROMIUM_SWITCHES) {
    if (value === undefined) app.commandLine.appendSwitch(name);
    else app.commandLine.appendSwitch(name, value);
  }
  app.on("session-created", setUpSession);
  await app.whenReady();
  setUpSession(defaultSession());
}

/** The exit code of a start that failed: the setup or the start threw. */
export const START_FAILED_EXIT = 1;

/**
 * Sets every session up (call before `ready`), then starts. A failure in either is logged and ends the app, which would otherwise
 * keep running with no window, unseen and holding the single-instance lock, so the next start only knocks on it.
 */
export function startWhenSetUp(
  app: SessionSource & { exit(code: number): void },
  defaultSession: () => AppSession,
  start: () => void | Promise<void>,
  log: (message: string, error: unknown) => void,
): Promise<void> {
  return setUpEverySession(app, defaultSession)
    .then(start)
    .catch((error: unknown) => {
      log("Studium Autopilot could not start:", error);
      app.exit(START_FAILED_EXIT);
    });
}
