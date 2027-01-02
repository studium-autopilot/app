/**
 * The Windows app's main process (docs/desktop.md): serves the web export from `app://studium`, opens the one window and answers
 * the bridge with the real things behind the app's `AppStoreDeps`: the university through packages/uni's sessions, the central data, the Postfach's
 * two mail connections, SQLite files, `safeStorage` secrets, the student's folder and the sync relay with its keys. What it takes from its
 * command line: `launch.ts`.
 */
import { randomBytes } from "node:crypto";
import { mkdirSync, rmSync } from "node:fs";
import { connect as connectTcp } from "node:net";
import { dirname, join } from "node:path";
import {
  BrowserWindow,
  Menu,
  Notification,
  app,
  dialog,
  ipcMain,
  nativeTheme,
  net,
  powerMonitor,
  protocol,
  safeStorage,
  session,
  shell,
  utilityProcess,
} from "electron";
// The platform over WebCrypto and the web streams, its own entry so the app's client bundle stays without it.
import { webPlatform, type WebGlobals } from "@studium-autopilot/connector/web";
import { systemClock } from "@studium-autopilot/core";
import { userAgent, type FetchLike } from "@studium-autopilot/uni";
import { createCentralGet } from "./central";
import { DISK_IO, createMainFiles } from "./files/documents";
import { isFromInternet } from "./files/internetMark";
import { createPdfTexts } from "./files/pdfText";
import { openDocument, revealDocuments } from "./files/shellOpen";
import { removeStaleStaging } from "./files/staging";
import { CHANNELS } from "../channels";
import { routeOfClick } from "./handover";
import { runHelper } from "./helper";
import { registerIpc } from "./ipc";
import { createMailGate } from "./mail/gate";
import { REFUSED_EXIT, launchOf, takesSwitches, type BuildKind } from "./launch";
import { createNotifier, planFile } from "./notifier";
import { profileOf } from "./profile";
import { mainRelayDial, mainRelayHttp, type NodeSocket } from "./relay/http";
import { idleSync } from "./relay/idleSync";
import { storeFailureName } from "@studium-autopilot/bridge/relay";
import { createMainRelay } from "./relay/mainRelay";
import { holdClose, quitHold } from "./relay/quitHold";
import { removeCreatedFolders } from "./refusedFolder";
import { APP_ORIGIN, APP_SCHEME, serveExport } from "./protocol";
import { startWhenSetUp } from "./sessions";
import { createDatabases, isNewAppDatabase } from "./store/database";
import { loginStateFile } from "./store/loginStateFile";
import { PASSWORD_KEY, USERNAME_KEY, createVault, rendererSecrets } from "./store/secrets";
import { createSuggestionPost } from "./suggestion";
import { createToasts } from "./toasts";
import { createUniGate } from "./uni/gate";
import { createLoginWatch } from "./uni/loginWatch";
import { MIN_WIDTH, guardContents, windowOptions } from "./window";
import { createWindowsReminders } from "./windowsReminders";
import { minimumWidth, zoomKey, zoomStep } from "./zoom";

/** Which build this is: `scripts/build.mjs` writes it in (`launch.ts`), here only, so the install check's build differs in one line. */
declare const SA_BUILD: BuildKind;
const build: BuildKind = SA_BUILD;
/** `APP_ID` of `scripts/installer.mjs`, written in by the build too. */
declare const SA_APP_ID: string;
/** `CLICK_CLASS_ID` of `scripts/storeExtensions.mjs`. */
declare const SA_CLICK_CLASS_ID: string;
const APP_ID = SA_APP_ID;
const switches = takesSwitches(build, app.isPackaged);
const launch = launchOf(process.argv, {
  firstArg: process.defaultApp ? 2 : 1,
  build,
  packaged: app.isPackaged,
  hasSwitch: (name) => app.commandLine.hasSwitch(name),
});

// Node's fetch; the package types the signal by what it uses.
const nodeFetch: FetchLike = (url, init) =>
  fetch(url, {
    method: init.method,
    headers: init.headers,
    redirect: init.redirect,
    credentials: init.credentials,
    ...(init.body !== null ? { body: init.body } : {}),
    signal: init.signal as AbortSignal,
  });

function start(profileFolder: string | null, query: string): void {
  const profile = profileOf(
    { userData: app.getPath("userData"), documents: app.getPath("documents"), temp: app.getPath("temp") },
    profileFolder,
  );
  for (const folder of [profile.data, profile.tmp, profile.documents]) mkdirSync(folder, { recursive: true });
  process.chdir(profile.workingFolder);
  // A copy across drives that a crash cut short; only files older than this start, so no move of this run is touched.
  void removeStaleStaging(profile.documents, Date.now());
  // A picked file a crash cut short on its way in ("Datei hinzufügen", `native/desktopFiles.ts`): nothing is in flight yet.
  rmSync(join(profile.tmp, "eigene"), { recursive: true, force: true, maxRetries: 2 });
  // Attachments a mail page opened last time (the page deletes its own when it closes, unless a program still held one open).
  const { attachments } = profile;
  try {
    rmSync(attachments, { recursive: true, force: true, maxRetries: 2 });
  } catch {
    // One still open in another program: the next start takes it.
  }
  mkdirSync(attachments, { recursive: true });
  protocol.handle(APP_SCHEME, serveExport(join(__dirname, "web"), net, switches));

  const placeholder = `sa-stored-password-${randomBytes(24).toString("hex")}`;
  const vault = createVault(join(profile.data, "secrets.json"), {
    encrypt: (plain) => safeStorage.encryptStringAsync(plain),
    decrypt: async (sealed) => (await safeStorage.decryptStringAsync(Buffer.from(sealed))).result,
  });
  const watch = createLoginWatch({ store: loginStateFile(join(profile.data, "login-state.json")), clock: systemClock });
  // Nothing of the app's environment, command line or output goes to the process that parses strangers' files.
  const pdfTexts = createPdfTexts(() =>
    utilityProcess.fork(join(__dirname, "pdfText.cjs"), [], { serviceName: "PDF-Text", env: {}, stdio: "ignore" }),
  );
  const files = createMainFiles({ documents: profile.documents, tmp: profile.tmp, attachments }, DISK_IO, (full) =>
    pdfTexts.read(full),
  );
  // Read before anything opens it: a new database means a relay space in the vault is an earlier install's (`relay/mainRelay.ts`).
  const newDatabase = isNewAppDatabase(profile.data);
  const databases = createDatabases(profile.data);
  const gate = createUniGate({
    fetch: nodeFetch,
    clock: systemClock,
    sleep: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
    userAgent: userAgent(`${app.getVersion()}-windows`),
    openWriter: async (destination) => {
      const writer = await files.openWriter(destination);
      return { write: (bytes) => files.writeChunk(writer, bytes), close: () => files.closeWriter(writer) };
    },
    placeholder,
    readStoredPassword: () => vault.get(PASSWORD_KEY),
    watch,
  });
  const mail = createMailGate({
    net: { dial: (host, port) => connectTcp({ host, port }) },
    placeholder,
    readStoredLogin: async () => {
      const [username, password] = [await vault.get(USERNAME_KEY), await vault.get(PASSWORD_KEY)];
      return username && password ? { username, password } : null;
    },
    claimStored: () => watch.mailClaim(),
  });
  const relay = createMainRelay({
    vault,
    http: mainRelayHttp((url, init) => fetch(url, init)),
    dial: mainRelayDial(WebSocket as unknown as NodeSocket),
    platform: webPlatform(globalThis as unknown as WebGlobals),
    clock: systemClock,
    newDatabase,
    // As the start's failure is logged, but by its kind and code only: the message could quote the item being written.
    onError: (error) =>
      console.error("Studium Autopilot: the relay's secret could not be kept:", storeFailureName(error)),
    log: (line) => console.info(`Studium Autopilot: ${line}`),
  });
  // The window's close and the idle check talk to the page once it exists; neither sends anything to the relay itself.
  let toPage: ((channel: string, value?: unknown) => void) | null = null;
  relay.onChange(() => toPage?.(CHANNELS.relaySyncRequest));
  relay.onLive((state) => toPage?.(CHANNELS.relayLiveState, state));
  const closing = quitHold({
    inSpace: () => relay.inSpace(),
    askFlush: () => toPage?.(CHANNELS.relayQuitting),
    uploadsDone: () => relay.uploadsDone(),
    sleep: (ms, signal) =>
      new Promise((resolve) => {
        const timer = setTimeout(resolve, ms);
        signal.addEventListener("abort", () => (clearTimeout(timer), resolve()), { once: true });
      }),
  });
  const toasts = createToasts({
    create: (options) => new Notification(options),
    opened: () => {
      if (window.isMinimized()) window.restore();
      window.show();
      window.focus();
      toPage?.(CHANNELS.notificationsOpened);
    },
    onFailed: (reason) => console.error("Studium Autopilot: Windows showed no notification:", reason),
  });
  // Only a Store package has the identity Windows takes reminders from (`scripts/storeExtensions.mjs`).
  const remindersWhenClosed = process.windowsStore === true;
  const onError = (error: unknown) =>
    console.error("Studium Autopilot: the reminders could not be saved:", (error as { code?: unknown }).code);
  const reminders = remindersWhenClosed
    ? createWindowsReminders({ run: runHelper(join(dirname(process.execPath), "reminders.exe")), onError })
    : createNotifier({
        plan: planFile(join(profile.data, "reminders.json")),
        clock: systemClock,
        show: toasts.show,
        onError,
      });
  const openFolders = [profile.documents, attachments];
  registerIpc(ipcMain, {
    info: {
      appVersion: app.getVersion(),
      documentsFolder: profile.documents,
      attachmentsFolder: attachments,
      remindersWhenClosed,
    },
    gate,
    central: createCentralGet({ fetch: nodeFetch }),
    suggest: createSuggestionPost((url, init) => fetch(url, init)),
    databases,
    secrets: rendererSecrets(vault, placeholder, () => watch.reset()),
    files,
    mail,
    openDocument: (uri) => openDocument(openFolders, { shell, isFromInternet }, uri),
    revealDocuments: (uris) => revealDocuments(openFolders, shell, uris),
    relay,
    reminders,
    toasts,
    relayFlushed: () => closing.flushed(),
    setAppearance: (appearance) => void (nativeTheme.themeSource = appearance),
    zoom: (change) => zoomWindow(change),
  });
  let quitting = false;
  app.on("will-quit", (event) => {
    if (quitting) return;
    quitting = true;
    mail.closeAll();
    pdfTexts.close();
    databases.closeAll();
    const handingOver = reminders.stop();
    if (!handingOver) return;
    event.preventDefault();
    // Without a window for a moment; not for long, as a new start would end for this one.
    setTimeout(() => app.quit(), 5000);
    void handingOver.then(() => app.quit());
  });

  // No menu, and with it none of Electron's default shortcuts: Ctrl+R and F5 reload nothing (the page refreshes the study with
  // them, `RefreshButton`), and Ctrl+Shift+I opens no developer tools.
  Menu.setApplicationMenu(null);
  const window = new BrowserWindow(windowOptions(join(__dirname, "preload.cjs"), switches));
  window.removeMenu();
  guardContents(window.webContents, switches, (url) => shell.openExternal(url));
  // Strg + Plus, Minus and 0, and Strg with the wheel (which Electron leaves to the app), step the size (`zoom.ts`); the window's
  // least width follows it, also for the size Chromium kept from the last start.
  const zoomWindow = (change: Parameters<typeof zoomStep>[1]) => {
    const zoom = zoomStep(window.webContents, change);
    const least = minimumWidth(zoom, MIN_WIDTH);
    window.setMinimumSize(least, window.getMinimumSize()[1] ?? 0);
    const [width = 0, height = 0] = window.getSize();
    if (width < least && !window.isMaximized() && !window.isFullScreen()) window.setSize(least, height);
    return zoom;
  };
  window.webContents.on("before-input-event", (event, input) => {
    const change = zoomKey(input);
    if (!change) return;
    event.preventDefault();
    zoomWindow(change);
  });
  window.webContents.on("zoom-changed", (_event, direction) => void zoomWindow(direction));
  window.webContents.on("did-finish-load", () => void zoomWindow(null));
  window.once("ready-to-show", () => window.show());
  toPage = (channel, value) => {
    if (!window.isDestroyed()) window.webContents.send(channel, value);
  };
  const held = holdClose(window, () => closing.hold());
  // The page keeps the window open while a mail is written (`ComposeForm`), which Electron does without a word: ask here.
  window.webContents.on("will-prevent-unload", (event) => {
    const answer = dialog.showMessageBoxSync(window, {
      type: "warning",
      message: "Deine Mail ist noch nicht gesendet.",
      detail: "Schließt du das Fenster, geht verloren, was du geschrieben hast.",
      buttons: ["Weiterschreiben", "Trotzdem schließen"],
      defaultId: 0,
      cancelId: 0,
      noLink: true,
    });
    if (answer === 1) event.preventDefault();
    else held.stayedOpen();
  });
  const requestSync = () =>
    void relay.inSpace().then(
      (inSpace) => inSpace && toPage?.(CHANNELS.relaySyncRequest),
      () => undefined,
    );
  const returns = idleSync({
    idleSeconds: () => powerMonitor.getSystemIdleTime(),
    now: () => Date.now(),
    focused: () => !window.isDestroyed() && window.isFocused(),
    request: requestSync,
    setInterval: (run, ms) => setInterval(run, ms),
    clearInterval: (timer) => clearInterval(timer as ReturnType<typeof setInterval>),
  });
  powerMonitor.on("resume", () => returns.away());
  powerMonitor.on("resume", () => reminders.check());
  powerMonitor.on("unlock-screen", () => returns.away());
  window.on("focus", () => returns.focus());
  window.on("closed", () => returns.stop());
  reminders.check();
  if (remindersWhenClosed) {
    // A click can have started the app. Electron takes it from Windows only once it was asked for notifications at all.
    Notification.isSupported();
    Notification.handleActivation((click) => {
      const route = routeOfClick(click.arguments);
      if (route !== null) toasts.clicked(route);
    });
  }
  void window.loadURL(`${APP_ORIGIN}/${query}`);
}

// A refused start ends here, before the app is ready: no window, no profile, and Chromium opens no debugging port (it would at
// ready). It doesn't take the single-instance lock either, so a running app is neither asked nor told.
if (launch.kind === "refused") {
  // Chromium made the folder `--user-data-dir` names before this script ran; a minute's slack for how late Node's clock started.
  const userDataDir = app.commandLine.getSwitchValue("user-data-dir");
  if (userDataDir) removeCreatedFolders(userDataDir, Date.now() - process.uptime() * 1000 - 60_000);
  app.exit(REFUSED_EXIT);
} else {
  const { profileFolder, query } = launch;
  // Before the single-instance lock, which Chromium keeps in the profile's folder: a throwaway profile never makes the real one.
  if (profileFolder) app.setPath("userData", join(profileFolder, "userData"));
  // The class the package's manifest names for clicks.
  if (process.windowsStore) app.setToastActivatorCLSID(SA_CLICK_CLASS_ID);
  // Windows files a notification under the app it knows by this id, the installer's. A Store package has its own from Windows, and a
  // start from source must not take it: Windows would send the installed app's clicks to the bare Electron.
  if (app.isPackaged && !process.windowsStore) app.setAppUserModelId(APP_ID);
  if (!app.requestSingleInstanceLock()) app.quit();
  else {
    protocol.registerSchemesAsPrivileged([
      { scheme: APP_SCHEME, privileges: { standard: true, secure: true, supportFetchAPI: true } },
    ]);
    // A second start's command line is never read: it only brings this window to the front.
    app.on("second-instance", () => BrowserWindow.getAllWindows()[0]?.focus());
    app.on("window-all-closed", () => app.quit());
    // Every session is set up before the start loads a page or reaches the network in it; a failure ends the app.
    void startWhenSetUp(
      app,
      () => session.defaultSession,
      () => start(profileFolder, query),
      console.error,
    );
  }
}
