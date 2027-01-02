/**
 * Proves a built installer on this PC (docs/desktop.md) without touching the student's own app. On the shipped
 * bits: installs the installer silently (`/S`) per user, checks the exe, the Start-menu entry, the uninstall entry's Publisher,
 * that no updater copy stayed, every fuse `installer.mjs` sets, the packaged window options and that no updater is packed; then
 * starts the installed exe once per switch of `checkCopy.mjs` and checks each start is refused (exit 64 within seconds, before a
 * window), that no port it names ever accepts a connection and that no folder it names appears. The shipped app takes no switch,
 * so the screens are driven on the install check's copy (`dist.mjs`, `artifacts/desktop-check`), after proving it is the
 * installed release but for `SA_BUILD`: the same files in `app.asar` but that one line of `main.cjs`, the same fuses. That copy
 * starts with a throwaway profile in demo mode on Monday 16.11.2026, and over Chrome's debugging port Heute has to show the next
 * deadline, the page has to have the bridge but no Node, and the app's processes must hold no connection off this PC. Then it
 * uninstalls silently and checks that the install folder and Start-menu entry are gone while the profile's
 * `Documents\Studium Autopilot` stayed. Refuses to run when the app is installed already, or when the real
 * `Documents\Studium Autopilot` or `%APPDATA%\Studium Autopilot` exists (a start the lock failed to refuse would use them); they
 * must still be absent afterwards.
 *
 *   node apps/desktop/scripts/install-check.mjs [<installer.exe>]     (default: the one in artifacts/desktop)
 */
/* global window, document -- inside page.evaluate, which runs in the page */
import { spawn, spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readdirSync, rmSync } from "node:fs";
import { connect } from "node:net";
import { homedir, tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { extractFile } from "@electron/asar";
import { FuseV1Options, getCurrentFuseWire } from "@electron/fuses";
import { chromium } from "@playwright/test";
import { asarFiles, copyProblems, REFUSED_EXIT, refusedStarts } from "./checkCopy.mjs";
import { FUSES, fuseStates, PACKAGE_NAME, PRODUCT_NAME, PUBLISHER } from "./installer.mjs";

const here = dirname(dirname(fileURLToPath(import.meta.url)));
const root = join(here, "..", "..");
const QUERY = "?saDemo=1&saDate=2026-11-16";
const PORT = 9300 + Math.floor(Math.random() * 600);
const started = Date.now();
const step = (text) => console.log(`install-check: ${Math.round((Date.now() - started) / 1000)}s ${text}`);
const fail = (text) => {
  throw new Error(text);
};
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
async function until(what, test, ms) {
  for (const deadline = Date.now() + ms; Date.now() < deadline; await sleep(500)) if (await test()) return;
  fail(`timed out: ${what}`);
}

const installer =
  process.argv[2] ??
  readdirSync(join(root, "artifacts/desktop"))
    .filter((name) => name.endsWith(".exe"))
    .map((name) => join(root, "artifacts/desktop", name))[0];
if (!installer || !existsSync(installer)) fail("no installer: build one with `npm run dist -w apps/desktop`");
const checkExe = join(root, "artifacts", "desktop-check", "win-unpacked", `${PRODUCT_NAME}.exe`);
if (!existsSync(checkExe))
  fail(`no install check's copy ${checkExe}: \`npm run dist -w apps/desktop\` builds it with the installer`);

const appData = process.env.APPDATA ?? join(homedir(), "AppData", "Roaming");
const localAppData = process.env.LOCALAPPDATA ?? join(homedir(), "AppData", "Local");
const installDir = join(localAppData, "Programs", PACKAGE_NAME);
const updaterCopy = join(localAppData, `${PACKAGE_NAME}-updater`);
const exe = join(installDir, `${PRODUCT_NAME}.exe`);
const startMenu = join(appData, "Microsoft", "Windows", "Start Menu", "Programs", `${PRODUCT_NAME}.lnk`);
const powershell = (command) =>
  spawnSync("powershell.exe", ["-NoProfile", "-NonInteractive", "-Command", command], {
    encoding: "utf8",
  }).stdout.trim();
const realDocuments = join(powershell("[Environment]::GetFolderPath('MyDocuments')"), PRODUCT_NAME);
const realAppData = join(appData, PRODUCT_NAME);
const realFolders = () => [realDocuments, realAppData].filter((folder) => existsSync(folder));

/** What Windows starts for a link to the app (`installer.nsh`), or "" without the entry. */
const linkCommand = () =>
  powershell(
    "(Get-ItemProperty 'HKCU:\\Software\\Classes\\studiumautopilot\\shell\\open\\command' -ErrorAction SilentlyContinue).'(default)'",
  );

/** Remote addresses of TCP connections the app's processes hold, except this PC's own. */
function offMachineConnections() {
  const out = powershell(
    `$ids = (Get-CimInstance Win32_Process -Filter "Name='${PRODUCT_NAME}.exe'").ProcessId; if ($ids) { Get-NetTCPConnection -OwningProcess $ids -ErrorAction SilentlyContinue | ? { $_.RemoteAddress -notin @('127.0.0.1','::1','0.0.0.0','::') } | % { "$($_.RemoteAddress):$($_.RemotePort)" } }`,
  );
  return out ? out.split(/\r?\n/) : [];
}
const appRunning = () =>
  powershell(`(Get-CimInstance Win32_Process -Filter "Name='${PRODUCT_NAME}.exe'" | Measure-Object).Count`) !== "0";
const accepts = (port) =>
  new Promise((resolve) => {
    const socket = connect({ host: "127.0.0.1", port }, () => {
      socket.destroy();
      resolve(true);
    });
    socket.on("error", () => resolve(false));
  });
/** An exe's whole fuse wire as `index=byte` entries (with the wire's version), the ones installer.mjs leaves alone included. */
const fuseWire = async (path) =>
  Object.entries(await getCurrentFuseWire(path))
    .map(([key, value]) => `${key}=${value}`)
    .sort();

/** Starts the installed exe with one switch: it has to exit with the refusal's code, and nothing it names may listen or appear. */
async function refusedStart({ arg, port, folder }, env) {
  const begun = Date.now();
  const child = spawn(exe, [arg], { env, stdio: "ignore" });
  let code = null;
  const exited = new Promise((resolve) => child.on("exit", (exitCode) => resolve((code = exitCode))));
  let listened = false;
  while (code === null && Date.now() - begun < 20_000) {
    if (port && (await accepts(port))) listened = true;
    await sleep(50);
  }
  if (code === null) {
    child.kill();
    fail(`${arg}: still running after 20 s`);
  }
  await exited;
  if (port && (await accepts(port))) listened = true;
  step(
    `${arg}: exit ${code} after ${Date.now() - begun} ms${port ? `, port ${port} ${listened ? "ACCEPTED" : "never accepted"}` : ""}${folder ? `, ${folder} ${existsSync(folder) ? "EXISTS" : "absent"}` : ""}`,
  );
  if (code !== REFUSED_EXIT) fail(`${arg}: exit ${code}, not ${REFUSED_EXIT}`);
  if (listened) fail(`${arg}: something listened on ${port}`);
  if (folder && existsSync(folder)) fail(`${arg}: ${folder} was made`);
  if (appRunning()) fail(`${arg}: a process of the app stayed`);
}

if (existsSync(installDir) || existsSync(startMenu) || existsSync(updaterCopy))
  fail(`${PRODUCT_NAME} is installed already (${installDir}): leaving it alone`);
if (appRunning()) fail(`${PRODUCT_NAME}.exe is running`);
if (realFolders().length > 0)
  fail(
    `the app's real folders exist (${realFolders().join(", ")}): a start the lock failed to refuse would write into them`,
  );
step(`the real Documents\\${PRODUCT_NAME} and %APPDATA%\\${PRODUCT_NAME} are absent`);

const profile = mkdtempSync(join(tmpdir(), "sa-desktop-install-"));
const env = { ...process.env };
delete env.ELECTRON_RUN_AS_NODE;
let code = 0;
let browser;
let installed = false;
const uninstall = () => spawnSync(join(installDir, `Uninstall ${PRODUCT_NAME}.exe`), ["/S"], { stdio: "inherit" });
try {
  step(`installing ${installer} silently`);
  const install = spawnSync(installer, ["/S"], { stdio: "inherit" });
  installed = true;
  if (install.status !== 0) fail(`installer exit ${install.status}`);
  if (!existsSync(exe)) fail(`no ${exe}`);
  if (!existsSync(startMenu)) fail(`no Start-menu entry ${startMenu}`);
  step(`installed ${exe}; Start menu ${startMenu}`);
  const publisher = powershell(
    `Get-ItemProperty 'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\*' | ? { $_.DisplayName -like '${PRODUCT_NAME}*' } | % { $_.Publisher }`,
  );
  step(`uninstall entry's Publisher: ${JSON.stringify(publisher)}`);
  if (publisher !== PUBLISHER) fail(`Publisher ${JSON.stringify(publisher)}, not ${JSON.stringify(PUBLISHER)}`);
  const links = linkCommand();
  step(`links to the app start ${links}`);
  if (links !== `"${exe}" "%1"`) fail("the command for links to the app");
  if (appRunning()) fail("the silent install started the app (with the real profile)");
  if (existsSync(updaterCopy)) fail(`the installer left its copy for an updater: ${updaterCopy}`);
  step(`no ${updaterCopy}`);

  const wire = await getCurrentFuseWire(exe);
  const fuses = Object.fromEntries(
    Object.entries(FuseV1Options)
      .filter(([name]) => Number.isNaN(Number(name)))
      .map(([name, index]) => [name, wire[index] === 49 ? "on" : wire[index] === 48 ? "off" : "absent"]),
  );
  step(`fuses ${JSON.stringify(fuses)}`);
  const wrong = Object.entries(fuseStates(FUSES)).filter(([name, state]) => fuses[name] !== state);
  if (wrong.length > 0)
    fail(
      `fuses not as installer.mjs sets them: ${wrong.map(([name, state]) => `${name} ${fuses[name]}, not ${state}`).join("; ")}`,
    );
  step(`all ${Object.keys(FUSES).length} fuses installer.mjs sets are as set`);

  const asar = join(installDir, "resources", "app.asar");
  const main = extractFile(asar, "dist/main.cjs").toString("utf8");
  const preferences = /contextIsolation: true,\s*nodeIntegration: false,\s*sandbox: true,/.test(main);
  step(`packaged window options contextIsolation true, nodeIntegration false, sandbox true: ${preferences}`);
  if (!preferences) fail("packaged window options");
  const updater = ["app-update.yml", "dev-app-update.yml"].filter((name) =>
    existsSync(join(installDir, "resources", name)),
  );
  if (updater.length > 0 || /electron-updater|autoUpdater/.test(main))
    fail(`updater in the installed app: ${updater.join(", ")}`);
  step("no app-update.yml and no updater in main.cjs");

  const checkAsar = join(dirname(checkExe), "resources", "app.asar");
  const release = { files: asarFiles(asar), main, fuses: await fuseWire(exe) };
  const copy = {
    files: asarFiles(checkAsar),
    main: extractFile(checkAsar, "dist/main.cjs").toString("utf8"),
    fuses: await fuseWire(checkExe),
  };
  const problems = copyProblems(release, copy);
  if (problems.length > 0)
    fail(`the install check's copy isn't the installed release but for SA_BUILD: ${problems.slice(0, 10).join("; ")}`);
  step(
    `the install check's copy is the installed release but for SA_BUILD: ${release.files.size} files in app.asar, the fuses alike`,
  );

  const refusedFolder = join(profile, "refused", "x");
  const ports = [PORT + 1, PORT + 2];
  for (const start of refusedStarts(refusedFolder, ports)) await refusedStart(start, env);
  if (realFolders().length > 0) fail(`a refused start made ${realFolders().join(", ")}`);
  step(`the installed app refused every switch; the real folders are still absent`);

  spawn(checkExe, [`--sa-profile=${profile}`, `--sa-query=${QUERY}`, `--remote-debugging-port=${PORT}`], {
    env,
    stdio: "ignore",
  });
  await until(
    "the debugging port",
    async () => {
      browser = await chromium.connectOverCDP(`http://127.0.0.1:${PORT}`).catch(() => undefined);
      return browser !== undefined;
    },
    60_000,
  );
  let page;
  await until(
    "the app's page",
    () => {
      page = browser
        .contexts()
        .flatMap((context) => context.pages())
        .find((candidate) => candidate.url().startsWith("app://studium"));
      return page !== undefined;
    },
    60_000,
  );
  await page.waitForSelector("html[data-sa-ready]", { state: "attached", timeout: 120_000 });
  const reach = await page.evaluate(() => ({
    bridge: typeof window.studiumDesktop,
    require: typeof window.require,
    node: typeof window.process?.versions?.node,
  }));
  step(`page ${JSON.stringify(reach)}`);
  if (reach.bridge !== "object" || reach.require !== "undefined" || reach.node !== "undefined")
    fail("bridge without Node");
  await page.getByText("Abgabe Übungsblatt 4").first().waitFor({ timeout: 60_000 });
  step(`Heute shows the next deadline (${await page.evaluate(() => document.title)})`);
  const connections = offMachineConnections();
  step(`connections off this PC: ${connections.length === 0 ? "none" : connections.join(", ")}`);
  if (connections.length > 0) fail("the app connected off this PC in demo mode");
  const documents = join(profile, "Documents", PRODUCT_NAME);
  step(`${readdirSync(documents, { recursive: true }).length} entries in the profile's Documents\\${PRODUCT_NAME}`);

  await page.evaluate(() => window.close()).catch(() => undefined);
  await until("the app to quit", () => !appRunning(), 30_000).catch(() => {
    step("the app didn't quit on window.close(); ending it");
    powershell(`Stop-Process -Name '${PRODUCT_NAME}' -Force`);
  });
  await until("the app's processes to end", () => !appRunning(), 30_000);

  step("uninstalling silently");
  // The uninstaller copies itself to %TEMP% and returns at once: wait until the install folder is gone.
  uninstall();
  // The shortcuts go after the folder.
  // Minutes on a busy PC: the install alone took 11 on 01.12. while other builds ran.
  await until(
    "the install folder and the Start-menu entry to go",
    () => !existsSync(installDir) && !existsSync(startMenu),
    900_000,
  );
  if (existsSync(updaterCopy)) fail(`the uninstall left ${updaterCopy}`);
  if (linkCommand() !== "") fail(`the uninstall left the links' entry: ${linkCommand()}`);
  step(`uninstalled: ${installDir} gone, Start-menu entry gone, links' entry gone`);
  if (!existsSync(documents) || readdirSync(documents).length === 0)
    fail("the profile's documents went with the uninstall");
  step(
    `the profile's Documents\\${PRODUCT_NAME} stayed (${readdirSync(documents, { recursive: true }).length} entries)`,
  );

  if (realFolders().length > 0) fail(`the real folders appeared: ${realFolders().join(", ")}`);
  step("the real Documents and %APPDATA% folders are still absent");
  console.log("install-check: ok");
} catch (error) {
  console.error(`install-check: FAILED: ${error instanceof Error ? error.message : String(error)}`);
  code = 1;
} finally {
  await browser?.close().catch(() => undefined);
  if (appRunning()) powershell(`Stop-Process -Name '${PRODUCT_NAME}' -Force`);
  // A failed check leaves nothing installed either.
  if (installed && existsSync(join(installDir, `Uninstall ${PRODUCT_NAME}.exe`))) {
    await until("the app's processes to end", () => !appRunning(), 30_000).catch(() => undefined);
    uninstall();
    await until("the install folder to go", () => !existsSync(installDir), 900_000).catch(() =>
      step(`${installDir} is still there`),
    );
  }
  rmSync(profile, { recursive: true, force: true, maxRetries: 5 });
  step(`throwaway profile removed: ${!existsSync(profile)}`);
}
process.exit(code);
