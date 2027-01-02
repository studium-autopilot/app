import { buildReminders } from "./reminders.mjs";
import { checkReminders } from "./remindersCheck.mjs";
import { checkAssistant } from "./smokeAssistant.mjs";
import { checkLinks, checkLinkStart } from "./smokeLinks.mjs";
import { checkPdfText } from "./smokePdf.mjs";
import { checkFirstStartAndRelay } from "./smokeRelay.mjs";
import { checkUnsentMail } from "./smokeUnsent.mjs";
import { buildWidgets } from "./widgets.mjs";
import { checkWidgets } from "./widgetsCheck.mjs";
/**
 * The Windows app's smoke test (docs/desktop.md): builds the main process and preload, starts Electron from source
 * with a throwaway profile (`--sa-profile`, so the real app data and Documents folder stay untouched) in demo mode on Monday
 * 16.11.2026, and checks through Playwright:
 * - the window's security options as Electron reports them, and that the page has the bridge but no Node;
 * - Heute shows the demo's next deadline; Unterlagen ("Neue Unterlagen") lists the demo's files after a reload, which reopens the
 *   database the first start wrote on disk;
 * - the demo's documents are real files in the profile's `Documents\Studium Autopilot`, each with the Mark-of-the-Web
 *   (`Zone.Identifier` with `ZoneId=3`, docs/desktop.md › Files);
 * - a staging file a crash left there is gone after the start, a student's file of a similar name is not;
 * - the Postfach (demo mailbox: demo mode never reaches a mail server, so the main process's mail connections are proven by
 *   `apps/desktop/src/main/mail/*.test.ts` against local fake servers instead) opens a mail, and its attachment is written into
 *   the profile's `Temp\Studium Autopilot\postfach`, with the Mark-of-the-Web, and handed to Windows' program from there. The main
 *   process's `shell` is replaced first, so the smoke starts no program on the PC; nothing lands in the student's folder.
 * - the PDFs' text (`smokePdf.mjs`): the new version names its changed pages, a word inside a PDF is found and opens it;
 * - Neuer Termin's Datum and Von take a click on their digits, then digits typed key by key, and the Termin is added;
 * - a module's "Datei hinzufügen" puts the file the chooser gives into the module's folder, whole and with the Mark-of-the-Web,
 *   and the module page then shows "Eigene Dateien";
 * - Kontakte & Orte's Alma tile hands its https link to the student's browser (the replaced `shell.openExternal`), and no window
 *   of the app opens;
 * - Einstellungen › Darstellung's Dunkel and Hell turn the page's `prefers-color-scheme` (Electron's `nativeTheme.themeSource`)
 *   whatever Windows uses, and Automatisch hands it back to Windows; Strg + Plus and Strg + 0 size the window (the main
 *   process's zoom, the window's least width with it), and Darstellung › Größe shows the size and its + steps it;
 * - linking an AI assistant sends nothing before the consent and words a refusal (`smokeAssistant.mjs`);
 * - a link opens its page in the running app, one to approve a sign-in its question, a hostile one nothing (`smokeLinks.mjs`);
 * - closing the window over an unsent mail asks, keeps it and asks again, and closes when told to (`smokeUnsent.mjs`);
 * - a first start (a second throwaway profile, not the demo; it fetches the central data as every first start does) shows the
 *   welcome without "Ich nutze die App schon auf einem anderen Gerät" (the build's deps have no relay until it ships, so it can't
 *   join); the page's secrets refuse the relay's items, and its bridge has the relay's calls, the setup steps' included. The join itself, against the relay's fake:
 *   `apps/mobile/src/native/desktopRelayKeeper.test.ts`.
 * - `reminders.exe`, which only the Store package carries, compiles and settles what became of a due reminder (`remindersCheck.mjs`).
 * - `widgets.exe`, the Store package's too, compiles and hands over the app's card (`widgetsCheck.mjs`).
 * Exit 0 when all hold, 1 with the reason otherwise. Needs the web export (`npm run build -w apps/desktop -- --web` once);
 * `--web` here builds it first.
 */
/* global window, document -- inside page.evaluate, which runs in the page */
import { spawnSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  utimesSync,
  writeFileSync,
} from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { _electron as electron } from "@playwright/test";

const here = dirname(dirname(fileURLToPath(import.meta.url)));
const executablePath = createRequire(import.meta.url)("electron");
const build = spawnSync(
  process.execPath,
  [join(here, "scripts/build.mjs"), ...(process.argv.includes("--web") ? ["--web"] : [])],
  { stdio: "inherit" },
);
if (build.status !== 0) process.exit(build.status ?? 1);

const profile = mkdtempSync(join(tmpdir(), "sa-desktop-smoke-"));
const firstStartProfile = mkdtempSync(join(tmpdir(), "sa-desktop-smoke-first-"));
const QUERY = "?saDemo=1&saDate=2026-11-16";
const step = (text) => console.log(`smoke: ${text}`);
const fail = (text) => {
  throw new Error(text);
};

buildReminders();
step(`reminders.exe compiles and settles ${checkReminders()} cases`);
await buildWidgets();
step(`widgets.exe compiles and hands over the right card in ${checkWidgets()} cases`);

const documents = join(profile, "Documents", "Studium Autopilot");
// What a crash in a move across drives leaves (the app's staging pattern), next to a student's file of a similar name.
const planted = join(documents, "Eigene Dateien");
const staleStaging = join(planted, ".Folien.pdf.0123456789ab.moving");
const studentsFile = join(planted, ".Folien.moving");
mkdirSync(planted, { recursive: true });
for (const file of [staleStaging, studentsFile]) {
  writeFileSync(file, "x");
  utimesSync(file, new Date(Date.now() - 3_600_000), new Date(Date.now() - 3_600_000));
}

/** Every file the app put under a folder, for the check that the demo's documents landed on disk. */
const filesUnder = (folder) =>
  readdirSync(folder, { recursive: true, withFileTypes: true }).filter(
    (entry) => entry.isFile() && entry.parentPath !== planted,
  );

// An agent's shell can carry ELECTRON_RUN_AS_NODE, which would start Electron as plain Node.
const env = { ...process.env };
delete env.ELECTRON_RUN_AS_NODE;

let app;
let code = 0;
try {
  app = await electron.launch({
    executablePath,
    args: [here, `--sa-profile=${profile}`, `--sa-query=${QUERY}`],
    env,
    timeout: 60_000,
  });
  const page = await app.firstWindow();
  page.on("pageerror", (error) => console.error(`page error: ${error.message}`));

  const options = await app.evaluate(({ BrowserWindow }) => {
    const preferences = BrowserWindow.getAllWindows()[0]?.webContents.getLastWebPreferences() ?? {};
    return {
      contextIsolation: preferences.contextIsolation,
      nodeIntegration: preferences.nodeIntegration,
      sandbox: preferences.sandbox,
    };
  });
  step(`window ${JSON.stringify(options)}`);
  if (options.contextIsolation !== true || options.nodeIntegration !== false || options.sandbox !== true)
    fail("window security options");

  await page.waitForSelector("html[data-sa-ready]", { state: "attached", timeout: 120_000 });
  // The bundle's own `process` holds only `env` (Expo's web shim); Node's would have `versions.node`.
  const reach = await page.evaluate(() => ({
    bridge: typeof window.studiumDesktop,
    mail: typeof window.studiumDesktop?.mail?.open,
    require: typeof window.require,
    node: typeof window.process?.versions?.node,
  }));
  step(`page ${JSON.stringify(reach)}`);
  if (
    reach.bridge !== "object" ||
    reach.mail !== "function" ||
    reach.require !== "undefined" ||
    reach.node !== "undefined"
  )
    fail("bridge without Node");

  await page.getByText("Abgabe Übungsblatt 4").first().waitFor({ timeout: 60_000 });
  step("Heute shows the next deadline");

  await page.evaluate((query) => window.location.assign(`/${query}&saRoute=/unterlagen/neu`), QUERY);
  await page.waitForSelector("html[data-sa-ready]", { state: "attached", timeout: 120_000 });
  await page.getByText("Neue Unterlagen", { exact: true }).first().waitFor({ timeout: 60_000 });
  // Titles carry soft hyphens and sit in one element with their tag ("neu"), so the page's visible text is what's matched.
  await page.waitForFunction(
    () => document.body.innerText.replaceAll(String.fromCharCode(0xad), "").includes("Course Outline"),
    null,
    { timeout: 60_000 },
  );
  step("Unterlagen lists the demo's files after a reload");

  const files = filesUnder(documents);
  step(
    `${files.length} files in Documents\\Studium Autopilot, e.g. ${files
      .slice(0, 2)
      .map((file) => file.name)
      .join(", ")}`,
  );
  if (files.length === 0) fail("no documents on disk");
  const zone = (file) => {
    try {
      return readFileSync(`${join(file.parentPath, file.name)}:Zone.Identifier`, "utf8");
    } catch {
      return "";
    }
  };
  const unmarked = files.filter((file) => !/^ZoneId=3\r?$/m.test(zone(file)));
  step(`${files.length - unmarked.length} of ${files.length} carry the Mark-of-the-Web`);
  if (unmarked.length > 0)
    fail(`documents without the Mark-of-the-Web: ${unmarked.map((file) => file.name).join(", ")}`);
  step(
    `after the start: stale staging file ${existsSync(staleStaging) ? "still there" : "gone"}, the student's file ${existsSync(studentsFile) ? "kept" : "gone"}`,
  );
  if (existsSync(staleStaging) || !existsSync(studentsFile)) fail("stale staging cleanup at start");

  // Opening an attachment hands it to Windows' program: recorded here instead, so the smoke starts nothing on the PC.
  const patched = await app.evaluate(({ shell }) => {
    globalThis.saOpened = [];
    shell.openPath = async (path) => (globalThis.saOpened.push(`open ${path}`), "");
    shell.showItemInFolder = (path) => void globalThis.saOpened.push(`show ${path}`);
    shell.openExternal = async (url) => void globalThis.saOpened.push(`external ${url}`);
    return ["openPath", "showItemInFolder", "openExternal"].every((name) =>
      shell[name].toString().includes("saOpened"),
    );
  });
  if (!patched) fail("could not stand in for the shell; not opening an attachment");
  await page.evaluate(
    (query) => window.location.assign(`/${query}&saRoute=${encodeURIComponent("/postfach/106?ordner=inbox")}`),
    QUERY,
  );
  await page.waitForSelector("html[data-sa-ready]", { state: "attached", timeout: 120_000 });
  const attachment = page.getByRole("button", { name: /Merkblatt Prüfungsanmeldung\.pdf/ }).first();
  await attachment.waitFor({ timeout: 60_000 });
  step("Postfach shows the demo mail with its attachment");
  await attachment.click();
  const postfach = join(profile, "Temp", "Studium Autopilot", "postfach");
  let opened = [];
  for (let i = 0; i < 100 && opened.length === 0; i++) {
    await new Promise((resolve) => setTimeout(resolve, 100));
    opened = await app.evaluate(() => globalThis.saOpened);
  }
  step(`attachment: ${opened.map((entry) => entry.replace(profile, "<profile>")).join(", ") || "not opened"}`);
  const [verb, ...rest] = (opened[0] ?? "").split(" ");
  const openedPath = rest.join(" ");
  if (
    opened.length !== 1 ||
    verb !== "open" ||
    !openedPath.startsWith(postfach + "\\") ||
    !openedPath.endsWith("Merkblatt Prüfungsanmeldung.pdf")
  ) {
    fail("the attachment wasn't opened from the attachment folder");
  }
  const attachmentZone = (() => {
    try {
      return readFileSync(`${openedPath}:Zone.Identifier`, "utf8");
    } catch {
      return "";
    }
  })();
  step(
    `attachment file ${existsSync(openedPath) ? "there" : "missing"}, ${/^ZoneId=3\r?$/m.test(attachmentZone) ? "with" : "without"} the Mark-of-the-Web`,
  );
  if (!existsSync(openedPath) || !/^ZoneId=3\r?$/m.test(attachmentZone)) fail("attachment file or its mark");
  if (filesUnder(documents).some((file) => file.name.startsWith("Merkblatt")))
    fail("an attachment in the student's folder");

  await checkPdfText({ app, page, query: QUERY, step, fail });

  // "Datei hinzufügen": a file the chooser gives lands in the module's folder, whole and with the Mark-of-the-Web.
  const own = join(profile, "Probeklausur-B180.txt");
  writeFileSync(own, "Probeklausur B180, eigene Datei\n".repeat(1000));
  await page.evaluate((query) => window.location.assign(`/${query}&saRoute=/studium/B180`), QUERY);
  await page.waitForSelector("html[data-sa-ready]", { state: "attached", timeout: 120_000 });
  await page.getByRole("button", { name: "Mehr", exact: true }).first().click();
  const [chooser] = await Promise.all([
    page.waitForEvent("filechooser", { timeout: 30_000 }),
    page.getByRole("button", { name: "Datei hinzufügen" }).first().click(),
  ]);
  await chooser.setFiles(own);
  let added = [];
  for (let i = 0; i < 100 && added.length === 0; i++) {
    await new Promise((resolve) => setTimeout(resolve, 100));
    added = filesUnder(documents).filter((file) => file.name.startsWith("Probeklausur-B180"));
  }
  const addedPath = added[0] ? join(added[0].parentPath, added[0].name) : "";
  const addedZone = addedPath ? zone(added[0]) : "";
  step(
    `Datei hinzufügen: ${addedPath ? addedPath.replace(profile, "<profile>") : "nothing added"}${addedZone.includes("ZoneId=3") ? ", with the Mark-of-the-Web" : ""}`,
  );
  if (
    added.length !== 1 ||
    readFileSync(addedPath, "utf8") !== readFileSync(own, "utf8") ||
    !/^ZoneId=3\r?$/m.test(addedZone)
  )
    fail("Datei hinzufügen");
  await page.getByText("Eigene Dateien").first().waitFor({ timeout: 30_000 });

  // Neuer Termin's Datum and Von take a click on their digits and then typing, key by key, as a student does (F1).
  await page.evaluate((query) => window.location.assign(`/${query}&saRoute=/termin-neu`), QUERY);
  await page.waitForSelector("html[data-sa-ready]", { state: "attached", timeout: 120_000 });
  await page.getByRole("textbox", { name: "Titel" }).fill("Smoke-Termin");
  const datum = page.getByRole("textbox", { name: "Datum" });
  await datum.click({ position: { x: 14, y: 14 } });
  await page.keyboard.type("10122026");
  const typedDay = await datum.inputValue();
  await page.getByRole("tab", { name: "Termin" }).click();
  await page
    .getByRole("switch", { name: /Uhrzeit/ })
    .first()
    .click();
  const von = page.getByRole("textbox", { name: "Von" });
  await von.click({ position: { x: 14, y: 14 } });
  await page.keyboard.type("0930");
  const typedTime = await von.inputValue();
  step(`Neuer Termin: Datum typed 10122026 → ${typedDay}, Von typed 0930 → ${typedTime}`);
  if (typedDay !== "2026-12-10" || typedTime !== "09:30") fail("typing a date or a time");
  await page.getByRole("button", { name: "Hinzufügen" }).first().click();
  await page.getByText("Termin angelegt.").first().waitFor({ timeout: 30_000 });

  // A link goes to the student's browser through the main process (`window.ts#openOutside`), recorded by the shell above.
  await app.evaluate(() => void (globalThis.saOpened = []));
  await page.evaluate((query) => window.location.assign(`/${query}&saRoute=/kontakte`), QUERY);
  await page.waitForSelector("html[data-sa-ready]", { state: "attached", timeout: 120_000 });
  const alma = page.getByRole("link", { name: /^Alma,/ }).first();
  await alma.waitFor({ timeout: 60_000 });
  await alma.click();
  let external = [];
  for (let i = 0; i < 50 && external.length === 0; i++) {
    await new Promise((resolve) => setTimeout(resolve, 100));
    external = await app.evaluate(() => globalThis.saOpened);
  }
  step(`Kontakte › Alma: ${external.join(", ") || "nothing opened"}`);
  if (external.length !== 1 || !/^external https:\/\/[^/]*alma\.uni-tuebingen\.de\//.test(external[0]))
    fail("a link didn't reach the browser");
  if ((await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().length)) !== 1)
    fail("a link opened a window of the app");

  // Darstellung: Dunkel and Hell turn the window's appearance whatever Windows uses, Automatisch hands it back to Windows.
  await page.evaluate((query) => window.location.assign(`/${query}&saRoute=/einstellungen/darstellung`), QUERY);
  await page.waitForSelector("html[data-sa-ready]", { state: "attached", timeout: 120_000 });
  // Playwright emulates a light page by default; the window's own appearance is what's checked here.
  await page.emulateMedia({ colorScheme: null });
  const scheme = async (choice) => {
    await page.getByText(choice, { exact: true }).first().click();
    await page.waitForTimeout(500);
    const [dark, source] = [
      await page.evaluate(() => window.matchMedia("(prefers-color-scheme: dark)").matches),
      await app.evaluate(({ nativeTheme }) => nativeTheme.themeSource),
    ];
    step(`Darstellung ${choice}: the page reads ${dark ? "dark" : "light"}, the window's theme source ${source}`);
    return { dark, source };
  };
  const darkChosen = await scheme("Dunkel");
  const lightChosen = await scheme("Hell");
  const systemChosen = await scheme("Automatisch");
  if (!darkChosen.dark || lightChosen.dark || systemChosen.source !== "system")
    fail("Darstellung doesn't reach the window");
  // Größe (F10): the keys reach the main process's zoom, and the row reads and steps it.
  const zoom = () => app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].webContents.getZoomFactor());
  // As Windows hands a key to the window, through `before-input-event` (Playwright's keys go to the page past it).
  const strg = (keyCode) =>
    app.evaluate(({ BrowserWindow }, code) => {
      const contents = BrowserWindow.getAllWindows()[0].webContents;
      for (const type of ["keyDown", "keyUp"]) contents.sendInputEvent({ type, keyCode: code, modifiers: ["control"] });
    }, keyCode);
  await strg("Plus");
  await page.waitForTimeout(500);
  const afterKey = await zoom();
  await page.getByText("110 %", { exact: true }).first().waitFor({ timeout: 10_000 });
  await page.getByRole("button", { name: "Größer" }).click();
  await page.getByText("125 %", { exact: true }).first().waitFor({ timeout: 10_000 });
  const afterButton = await zoom();
  const leastWidth = await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].getMinimumSize()[0]);
  await strg("0");
  await page.waitForTimeout(500);
  const afterReset = await zoom();
  await page.getByText("100 %", { exact: true }).first().waitFor({ timeout: 10_000 });
  step(
    `Größe: Strg + Plus → ${afterKey}, Größer → ${afterButton} (least width ${leastWidth}), Strg + 0 → ${afterReset}`,
  );
  if (afterKey !== 1.1 || afterButton !== 1.25 || afterReset !== 1) fail("the window's size");
  if (leastWidth !== 475) fail("the window's least width doesn't follow its size");

  await checkAssistant({ app, page, query: QUERY, step, fail });

  await checkLinks({ executablePath, here, profile, env, page, step, fail });

  await checkUnsentMail({ app, page, query: QUERY, step, fail });
  app = undefined;
  await checkLinkStart({ electron, executablePath, here, profile, query: QUERY, env, step });
  await checkFirstStartAndRelay({ executablePath, here, firstStartProfile, env, step, fail });
} catch (error) {
  const shot = join(tmpdir(), "sa-desktop-smoke-failure.png");
  await (
    await app?.firstWindow().catch(() => null)
  )
    ?.screenshot({ path: shot })
    .then(() => console.error(`smoke: screenshot ${shot}`))
    .catch(() => undefined);
  console.error(`smoke: FAILED: ${error instanceof Error ? error.message : String(error)}`);
  code = 1;
} finally {
  await app?.close().catch(() => undefined);
  for (const folder of [profile, firstStartProfile]) rmSync(folder, { recursive: true, force: true, maxRetries: 5 });
}
process.exit(code);
