/**
 * The Microsoft Store listing's pictures, from the Windows app itself (Electron from source, never the web harness, so the
 * desktop branches show: "Aktualisieren", the PC's words), in demo mode with a throwaway profile, so the real app data and
 * Documents stay untouched. Needs the web export (`pnpm --filter @studium-autopilot/desktop run build -- --web`).
 *
 *   node apps/desktop/store/shoot.mjs --profile <empty folder>            the screenshots and the 300×300 tile icon
 *   node apps/desktop/store/shoot.mjs --profile <empty folder> --demo-login <out folder>
 *                                                                          the certification notes' demo steps, typed as a
 *                                                                          tester types them, one picture per step
 *
 * Screenshots: a 1536×864 window (a 1920×1080 screen at 125 %, the commonest Windows laptop) at the display's own scale, so
 * 3072×1728 on a 200 % screen; the Store takes 1366×768 up to 3840×2160. Each screen also runs the web harness's text-fit probe
 * (`scripts/fit-probe.mjs`) and the framing check (`framing.mjs`), and the script fails when a text is cut, sticks out or breaks
 * inside a word, or lies under "Aktualisieren", ≡ or another floating control at every framing the screen allows. The demo's clock is
 * Tuesday 17.11.2026 at the real time of day (morning shots greet "Guten Morgen").
 */
/* global window, document -- inside page.evaluate, which runs in the page */
import { existsSync, mkdirSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { _electron as electron } from "@playwright/test";
import { PROBE_SOURCE } from "../../../scripts/fit-probe.mjs";
import { FRAMING_SOURCE, scrollPage } from "./framing.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const desktop = dirname(here);
const repo = resolve(desktop, "../..");
const WIDTH = 1536;
const HEIGHT = 864;
const QUERY = "?saDemo=1&saDate=2026-11-17";
/**
 * In the listing's order (README.md says why this order and this framing). `prepare` brings the screen into the state the picture
 * shows; `scroll` is how far the page may be scrolled, in px, searched in 2 px steps for the first place where nothing covers or
 * cuts a text (`framing.mjs`), else the first where nothing covers one (a line cut by the window's edge is then printed).
 */
const SCREENS = [
  { name: "01-heute", route: "/", scroll: [0, 120] },
  { name: "02-unterlagen", route: "/studium/S100", scroll: [0, 0] },
  { name: "03-termine", route: "/termine", prepare: ownDeadlineThenDecember, scroll: [0, 40] },
  {
    name: "04-studium",
    route: "/studium",
    prepare: (page) => page.getByText("Semester als Spalten", { exact: true }).first().click(),
    scroll: [0, 40],
  },
  { name: "05-lernplan", route: "/lernplan", scroll: [0, 0] },
  { name: "06-postfach", route: "/postfach", scroll: [0, 0] },
];

const arg = (name) => {
  const at = process.argv.indexOf(name);
  return at > 0 ? process.argv[at + 1] : undefined;
};
const profileArg = arg("--profile");
const demoLogin = arg("--demo-login");
if (!profileArg) {
  console.error("usage: node apps/desktop/store/shoot.mjs --profile <empty folder> [--demo-login <out folder>]");
  process.exit(2);
}
const profile = resolve(profileArg);
if (existsSync(profile) && readdirSync(profile).length > 0) {
  console.error(`${profile} is not empty: give a new folder, so the demo starts from a first start`);
  process.exit(2);
}
mkdirSync(profile, { recursive: true });

// An agent's shell can carry ELECTRON_RUN_AS_NODE, which would start Electron as plain Node.
const env = { ...process.env };
delete env.ELECTRON_RUN_AS_NODE;
const executablePath = createRequire(import.meta.url)("electron");
const args = [desktop, `--sa-profile=${profile}`, ...(demoLogin ? [] : [`--sa-query=${QUERY}`])];
const app = await electron.launch({ executablePath, args, env, timeout: 60_000 });
let failed;
try {
  const page = await app.firstWindow();
  page.on("pageerror", (error) => console.error(`page error: ${error.message}`));
  await app.evaluate(
    ({ BrowserWindow }, [w, h]) => BrowserWindow.getAllWindows()[0].setContentSize(w, h),
    [WIDTH, HEIGHT],
  );
  await page.waitForSelector("html[data-sa-ready]", { state: "attached", timeout: 120_000 });
  const shot = (path) => page.screenshot({ path, clip: { x: 0, y: 0, width: WIDTH, height: HEIGHT } });
  if (demoLogin) failed = !(await walkDemoLogin(page, shot, resolve(demoLogin)));
  else failed = !(await shootListing(app, page, shot));
} finally {
  await app.close();
  rmSync(profile, { recursive: true, force: true });
}
process.exit(failed ? 1 : 0);

/** The listing's screenshots and the tile icon; false when a screen's text doesn't fit. */
async function shootListing(app, page, shot) {
  const out = join(here, "screenshots");
  mkdirSync(out, { recursive: true });
  // The first refresh brings the demo's second version: its notice on Heute says it has arrived.
  await page.getByText("Abgabe Übungsblatt 4").first().waitFor({ timeout: 60_000 });
  await page
    .getByText(/\d Änderungen/)
    .first()
    .waitFor({ timeout: 120_000 });
  let fits = true;
  for (const screen of SCREENS) {
    const { name, route } = screen;
    if (route !== "/") {
      await page.evaluate(
        ([query, to]) => window.location.assign(`/${query}&saRoute=${encodeURIComponent(to)}`),
        [QUERY, route],
      );
      await page.waitForSelector("html[data-sa-ready]", { state: "attached", timeout: 120_000 });
    }
    await page.waitForTimeout(4000);
    if (screen.prepare) {
      await screen.prepare(page);
      await page.waitForTimeout(1500);
    }
    fits = (await frame(page, screen)) && fits;
    fits = (await reportFit(page, name)) && fits;
    const file = join(out, `${name}.png`);
    await shot(file);
    console.log(`${file}`);
  }
  // The Store's 1:1 app tile icon (300×300), from the app's icon at its full size.
  const icon = join(repo, "apps/mobile/assets/icon.png");
  const tile = await app.evaluate(({ nativeImage }, path) => {
    const image = nativeImage.createFromPath(path).resize({ width: 300, height: 300, quality: "best" });
    return { png: image.toPNG().toString("base64"), size: image.getSize() };
  }, icon);
  if (tile.size.width !== 300 || tile.size.height !== 300) throw new Error(`tile icon is ${JSON.stringify(tile.size)}`);
  writeFileSync(join(here, "tile-300.png"), Buffer.from(tile.png, "base64"));
  console.log(join(here, "tile-300.png"));
  return fits;
}

/**
 * Scrolls the screen to the first place in its `scroll` range where nothing covers or cuts a text, else to the first where nothing
 * covers one (printing the lines the window's edge cuts); false, with what covers what, when every place has a text under a
 * floating control.
 */
async function frame(page, { name, scroll: [from, to] }) {
  let fallback = null;
  let first = null;
  for (let y = from; y <= to; y += 2) {
    const at = await page.evaluate(scrollPage, y);
    await page.evaluate(
      () => new Promise((done) => window.requestAnimationFrame(() => window.requestAnimationFrame(done))),
    );
    const failures = await page.evaluate(FRAMING_SOURCE);
    if (failures.length === 0) {
      console.log(
        `${name}: framed at ${at} px, nothing under a floating control, no line cut by the window or a scroll view`,
      );
      return true;
    }
    first ??= failures;
    if (!fallback && failures.every((failure) => failure.kind === "edge")) fallback = { at, failures };
    if (at < y) break;
  }
  if (fallback) {
    await page.evaluate(scrollPage, fallback.at);
    await page.waitForTimeout(300);
    for (const failure of fallback.failures)
      console.log(
        `${name}: framed at ${fallback.at} px; the edge cuts "${failure.text}" (${failure.shown} of ${failure.of} px show)`,
      );
    return true;
  }
  await page.evaluate(scrollPage, from);
  for (const failure of first) {
    console.log(
      failure.kind === "covered"
        ? `${name}: covered "${failure.text}" under "${failure.control}"`
        : `${name}: edge "${failure.text}" (${failure.shown} of ${failure.of} px)`,
    );
  }
  return false;
}

/**
 * Termine: the month after today's, which shows every kind of date and no company's or foundation's name (the November of the
 * bundled public data has several), after the student added a deadline of their own for today: today's list under the month then
 * reaches down to where "Aktualisieren" floats, so the gap before "Später" lies under it, not a row's text.
 */
async function ownDeadlineThenDecember(page) {
  await page.getByLabel("Neuer Termin", { exact: true }).first().click();
  const title = page.getByLabel("Titel", { exact: true });
  await title.waitFor({ timeout: 30_000 });
  await title.fill("Bücher in der UB verlängern");
  await page.getByRole("button", { name: "Hinzufügen", exact: true }).first().click();
  await title.waitFor({ state: "hidden", timeout: 30_000 });
  await page.getByLabel("Nächster Monat", { exact: true }).first().click();
  // The toast "Termin angelegt." would float over the list.
  await page.waitForTimeout(500);
  await page.getByText("Termin angelegt.", { exact: true }).first().waitFor({ state: "hidden", timeout: 30_000 });
}

/** The text-fit probe on the screen as it stands: true when every text fits, the failures printed otherwise. */
async function reportFit(page, name) {
  const failures = await page.evaluate(PROBE_SOURCE);
  if (failures.length === 0) {
    console.log(`${name}: every text fits`);
    return true;
  }
  for (const failure of failures)
    console.log(`${name}: ${failure.kind} "${failure.text}" (${failure.marked ?? failure.word})`);
  return false;
}

/**
 * A first start as the certification notes describe it: "Los geht’s", the programme found by its search, "Weiter" on each step
 * with what is preselected otherwise, then user name "demo" and a password on the last step, "Verbinden". True when Heute shows
 * the demo's next deadline.
 */
async function walkDemoLogin(page, shot, out) {
  mkdirSync(out, { recursive: true });
  const click = async (label) => page.getByRole("button", { name: label, exact: true }).first().click();
  let step = 0;
  const record = async (what) => {
    step += 1;
    const file = join(out, `${String(step).padStart(2, "0")}-${what}.png`);
    await page.waitForTimeout(800);
    await shot(file);
    console.log(`${file}`);
  };
  await page.getByRole("button", { name: "Los geht’s", exact: true }).first().waitFor({ timeout: 60_000 });
  await record("willkommen");
  await click("Los geht’s");
  await page.getByRole("textbox", { name: "Studiengang suchen", exact: true }).fill("Economics and Business");
  await click("B.Sc. Economics and Business Administration");
  for (let i = 0; i < 12; i++) {
    await page.waitForTimeout(800);
    const userName = page.getByLabel("Benutzername", { exact: true });
    if (await userName.isVisible().catch(() => false)) break;
    const heading = await page.evaluate(() => document.querySelector("[role=heading]")?.textContent ?? "");
    await record(
      `schritt-${
        heading
          .replace(/­/g, "")
          .replace(/[^A-Za-zÄÖÜäöüß]+/g, "-")
          .replace(/^-|-$/g, "") || i + 1
      }`,
    );
    await click("Weiter");
  }
  await page.getByLabel("Benutzername", { exact: true }).fill("demo");
  await page.getByLabel("Passwort", { exact: true }).fill("beliebig");
  await record("uni-login");
  await click("Verbinden");
  const deadline = page.getByText("Abgabe Übungsblatt 4").first();
  const arrived = await deadline.waitFor({ timeout: 120_000 }).then(
    () => true,
    () => false,
  );
  await page.waitForTimeout(6000);
  await record(arrived ? "heute" : "kein-heute");
  console.log(arrived ? "demo login: Heute shows the demo's next deadline" : "demo login: Heute never showed the demo");
  return arrived;
}
